/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { createHash } from 'node:crypto';
import type { DocStore } from './docStore.js';
import type { GitHubApi, GitHubRepo } from './githubApi.js';
import type { ManifestValidator } from './validator.js';
import type { IndexPayload, IndexedRepository, ArodDocument, DivisionRecord } from './types.js';

const PER_PAGE = 100;
const MAX_PAGES = 10;

export interface SyncEngineOptions {
  api: GitHubApi;
  validator: ManifestValidator;
  docs: DocStore;
  intervalSeconds: number;
  maxRepos: number;
  /** When true, a manifest without a bound ownership record is rejected. */
  requireOwnership?: boolean;
  now?: () => Date;
}

export interface SyncStats {
  scanned: number;
  indexed: number;
  unchanged: number;
  skipped: number;
  errors: number;
}

export interface SyncResult {
  payload: IndexPayload;
  stats: SyncStats;
  warnings: string[];
}

type EntryMap = Map<string, IndexedRepository>;

/** Deterministic synchronization engine: fetches, validates and caches complete documents. */
export class SyncEngine {
  private readonly repoTags = new Map<number, string>();
  private readonly repoPages = new Map<number, GitHubRepo[]>();
  private readonly manifestTags = new Map<string, string>();
  private readonly previous: EntryMap = new Map();

  constructor(private readonly options: SyncEngineOptions) {}

  /** Restores the last known good entries so a 304 can be served without refetching. */
  seed(payload: IndexPayload | null): void {
    this.previous.clear();
    if (!payload) return;
    for (const division of payload.divisions) {
      for (const repository of division.repositories) {
        this.previous.set(repository.full_name, repository);
      }
    }
  }

  async run(): Promise<SyncResult> {
    const warnings: string[] = [];
    const stats: SyncStats = { scanned: 0, indexed: 0, unchanged: 0, skipped: 0, errors: 0 };
    const repositories = await this.listRepositories(warnings);
    const entries: IndexedRepository[] = [];

    for (const repository of repositories.slice(0, this.options.maxRepos)) {
      stats.scanned += 1;
      if (!isIndexable(repository)) {
        stats.skipped += 1;
        continue;
      }

      try {
        const entry = await this.syncRepository(repository, stats, warnings);
        if (entry) entries.push(entry);
      } catch (error) {
        stats.errors += 1;
        warnings.push(`${repository.full_name}: ${(error as Error).message}`);
        const fallback = this.previous.get(repository.full_name);
        if (fallback) entries.push(fallback);
      }
    }

    const payload = this.groupByDivision(entries);
    this.seed(payload);

    return { payload, stats, warnings: warnings.slice(0, 50) };
  }

  private async listRepositories(warnings: string[]): Promise<GitHubRepo[]> {
    const repositories: GitHubRepo[] = [];

    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const cachedEtag = this.repoTags.get(page);
      const response = await this.options.api.listOrgRepos(page, PER_PAGE, cachedEtag);

      if (response.status === 304 && cachedEtag) {
        const cached = this.repoPages.get(page);
        if (!cached) {
          warnings.push(`Repository page ${page} returned 304 without a cached body.`);
          break;
        }
        repositories.push(...cached);
        continue;
      }

      if (response.status !== 200 || !response.data) {
        warnings.push(`Repository page ${page} returned HTTP ${response.status}.`);
        break;
      }

      if (response.etag) this.repoTags.set(page, response.etag);
      this.repoPages.set(page, response.data);
      repositories.push(...response.data);

      if (response.data.length < PER_PAGE) break;
    }

    return repositories;
  }

  private async syncRepository(
    repository: GitHubRepo,
    stats: SyncStats,
    warnings: string[],
  ): Promise<IndexedRepository | null> {
    const branchUrl = this.options.api.rawUrl(repository.full_name, repository.default_branch);
    const etag = this.manifestTags.get(repository.full_name);
    const response = await this.options.api.fetchManifest(branchUrl, etag);

    if (response.status === 304) {
      const previous = this.previous.get(repository.full_name);
      const cached = previous && this.options.docs.get(previous.division_id, previous.name);
      if (previous && cached) {
        stats.unchanged += 1;
        return previous;
      }

      // The index survived a restart but the document cache did not: refetch the bytes.
      this.manifestTags.delete(repository.full_name);
      const retry = await this.options.api.fetchManifest(branchUrl);
      if (retry.status !== 200 || !retry.bytes) {
        warnings.push(`${repository.full_name}: manifest unchanged but the cached document is gone.`);
        stats.skipped += 1;
        return null;
      }
      return this.ingest(repository, retry.bytes, retry.etag, stats, warnings);
    }

    if (response.status === 404) {
      this.forget(repository);
      stats.skipped += 1;
      return null;
    }

    if (response.status !== 200 || !response.bytes) {
      throw new Error(`manifest fetch returned HTTP ${response.status}`);
    }

    return this.ingest(repository, response.bytes, response.etag, stats, warnings);
  }

  /** Validates raw manifest bytes, caches the document verbatim and builds its index entry. */
  private async ingest(
    repository: GitHubRepo,
    bytes: Uint8Array,
    etag: string | undefined,
    stats: SyncStats,
    warnings: string[],
  ): Promise<IndexedRepository> {
    if (etag) this.manifestTags.set(repository.full_name, etag);

    const { text, document } = decodeDocument(bytes);
    const validation = this.options.validator.validate(document);
    if (!validation.ok) {
      throw new Error(`invalid manifest: ${validation.issues.join('; ')}`);
    }

    if (document.metadata.repository.toLowerCase() !== repository.name.toLowerCase()) {
      throw new Error(
        `manifest repository "${document.metadata.repository}" does not match "${repository.name}"`,
      );
    }

    const ownershipSha256 = document.source?.ownership?.sha256 ?? null;
    if (this.options.requireOwnership && !ownershipSha256) {
      throw new Error(
        'manifest declares no ownership record (source.ownership.sha256); add alri-responsibility.arord and recompile',
      );
    }

    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const pinnedUrl = await this.pinnedManifestUrl(repository, this.options.api.rawUrl(repository.full_name, repository.default_branch), warnings);
    const ref = refFromUrl(pinnedUrl);
    const divisionId = validation.division.id;
    const name = repository.name;

    // The served payload is byte-identical to the manifest GitHub returned, so the
    // client can recompute the digest and compare it with the index.
    this.options.docs.put({
      division_id: divisionId,
      name,
      sha256,
      json: text,
      size: bytes.byteLength,
      fetched_at: (this.options.now?.() ?? new Date()).toISOString(),
    });

    const entry: IndexedRepository = {
      name,
      full_name: repository.full_name,
      title: document.metadata.title,
      division: validation.division.name,
      division_id: divisionId,
      team: document.metadata.team,
      version: document.metadata.version,
      license: document.metadata.license,
      status: document.metadata.status,
      ...(document.metadata.description ? { description: document.metadata.description } : {}),
      github_url: repository.html_url,
      doc_endpoint: `/arapi/opendocs/docs/${divisionId}/${name}`,
      sha256,
      ref,
      updated_at: document.metadata.updated_at,
      lead: document.metadata.lead ?? null,
      ownership_sha256: ownershipSha256,
      docs_updated_at: document.source?.docs_updated_at ?? null,
    };

    this.previous.set(repository.full_name, entry);
    stats.indexed += 1;
    return entry;
  }

  /** Drops an entry and its cached document when the repository disappears or turns private. */
  private forget(repository: GitHubRepo): void {
    const previous = this.previous.get(repository.full_name);
    if (previous) {
      this.options.docs.remove(previous.division_id, previous.name);
      this.previous.delete(repository.full_name);
    }
    this.manifestTags.delete(repository.full_name);
  }

  private async pinnedManifestUrl(
    repository: GitHubRepo,
    branchUrl: string,
    warnings: string[],
  ): Promise<string> {
    try {
      const head = await this.options.api.getBranchHead(repository.full_name, repository.default_branch);
      const sha = head.data?.object.sha;
      if (sha && /^[a-f0-9]{40}$/.test(sha)) {
        return this.options.api.rawUrl(repository.full_name, sha);
      }
      warnings.push(`${repository.full_name}: branch head SHA unavailable; using branch URL.`);
    } catch (error) {
      warnings.push(`${repository.full_name}: cannot pin to commit (${(error as Error).message}).`);
    }
    return branchUrl;
  }

  private groupByDivision(entries: IndexedRepository[]): IndexPayload {
    const byDivision = new Map<string, IndexedRepository[]>();
    for (const entry of entries) {
      const list = byDivision.get(entry.division_id) ?? [];
      list.push(entry);
      byDivision.set(entry.division_id, list);
    }

    const ordered: Array<{ division: DivisionRecord; repositories: IndexedRepository[] }> = [];
    for (const division of this.options.validator.divisions()) {
      const repositories = byDivision.get(division.id);
      if (repositories && repositories.length > 0) {
        ordered.push({
          division,
          repositories: repositories.sort((a, b) => a.name.localeCompare(b.name, 'en')),
        });
      }
    }

    return {
      schema_version: '1.0.0',
      generated_at: (this.options.now?.() ?? new Date()).toISOString(),
      sync_interval_seconds: this.options.intervalSeconds,
      divisions: ordered.map(({ division, repositories }) => ({
        id: division.id,
        name: division.name,
        repositories,
      })),
    };
  }
}

export function isIndexable(repository: GitHubRepo): boolean {
  if (repository.private !== false) return false;
  if (repository.archived) return false;
  if (repository.disabled) return false;
  if (repository.visibility !== undefined && repository.visibility !== 'public') return false;
  if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(repository.full_name)) return false;
  if (!/^[A-Za-z0-9._/-]{1,255}$/.test(repository.default_branch)) return false;
  return true;
}

function decodeDocument(bytes: Uint8Array): { text: string; document: ArodDocument } {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return { text, document: JSON.parse(text) as ArodDocument };
}

/** Extracts the ref segment(s) that precede the manifest file name. */
function refFromUrl(url: string): string {
  const segments = new URL(url).pathname.split('/').filter(Boolean);
  const marker = segments.lastIndexOf('alri-opendocs.arod');
  const base = segments[0] === 'raw' ? 1 : 0;
  if (marker <= base + 2) return 'main';
  return segments.slice(base + 2, marker).join('/');
}

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

/** Trips after N consecutive failures and blocks the loop for a cooldown window. */
export class CircuitBreaker {
  private failures = 0;
  private openUntil = 0;

  constructor(
    private readonly threshold = 5,
    private readonly cooldownMs = 30_000,
    private readonly now: () => number = Date.now,
  ) {}

  get state(): CircuitState {
    if (this.failures < this.threshold) return 'CLOSED';
    return this.now() < this.openUntil ? 'OPEN' : 'HALF_OPEN';
  }

  allow(): boolean {
    return this.state !== 'OPEN';
  }

  recordSuccess(): void {
    this.failures = 0;
    this.openUntil = 0;
  }

  recordFailure(): void {
    this.failures += 1;
    if (this.failures >= this.threshold) {
      this.openUntil = this.now() + this.cooldownMs;
    }
  }
}
