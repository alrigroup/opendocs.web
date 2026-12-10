/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DocStore, digest } from '../src/docStore.js';
import { type BinaryResponse, type GitHubApi, type GitHubRef, type GitHubRepo, type JsonResponse } from '../src/githubApi.js';
import { CircuitBreaker, SyncEngine, isIndexable } from '../src/sync.js';
import { ManifestValidator } from '../src/validator.js';

const SCHEMA_DIR = resolve(import.meta.dirname, '../schema');
const validator = new ManifestValidator(SCHEMA_DIR);

function manifest(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    schema_version: '1.1.0',
    metadata: {
      repository: 'example',
      title: 'Example',
      division: 'ALRI Development',
      team: 'Core Infrastructure',
      version: '1.2.0',
      license: 'ARGLP',
      status: 'stable',
      updated_at: '2026-12-10T12:00:00.000Z',
      tags: [],
      lead: 'alexsanderalri',
      ...(overrides.metadata as Record<string, unknown> | undefined),
    },
    executive_summary: 'Summary.',
    source: {
      docs_ref: 'b'.repeat(40),
      docs_updated_at: '2026-12-10T11:00:00.000Z',
      ownership: { path: 'alri-responsibility.arord', sha256: 'c'.repeat(64) },
      ...(overrides.source as Record<string, unknown> | undefined),
    },
    chapters: [
      {
        id: 'chapter',
        order: 1,
        title: 'Chapter',
        sections: [{ id: 'section', order: 1, title: 'Section', blocks: [{ type: 'paragraph', text: 'Hi.' }] }],
      },
    ],
  });
}

function repo(overrides: Partial<GitHubRepo> = {}): GitHubRepo {
  return {
    name: 'example',
    full_name: 'alrigroup/example',
    private: false,
    archived: false,
    visibility: 'public',
    default_branch: 'main',
    description: 'Example',
    html_url: 'https://github.com/alrigroup/example',
    pushed_at: '2026-12-10T12:00:00Z',
    ...overrides,
  };
}

class FakeApi implements GitHubApi {
  readonly calls: string[] = [];

  constructor(
    private readonly repos: GitHubRepo[],
    private readonly manifests: Map<string, { body: string; etag: string }>,
    private readonly sha = 'a'.repeat(40),
  ) {}

  async listOrgRepos(page: number, perPage: number, etag?: string): Promise<JsonResponse<GitHubRepo[]>> {
    this.calls.push(`list:${page}`);
    if (page > 1) return { status: 200, data: [], etag: '"page2"' };
    if (etag === '"page1"') return { status: 304, etag: '"page1"' };
    void perPage;
    return { status: 200, data: this.repos, etag: '"page1"' };
  }

  async getBranchHead(fullName: string, branch: string): Promise<JsonResponse<GitHubRef>> {
    this.calls.push(`head:${fullName}@${branch}`);
    return { status: 200, data: { object: { sha: this.sha, type: 'commit' } } };
  }

  async fetchManifest(url: string, etag?: string): Promise<BinaryResponse> {
    const segments = new URL(url).pathname.split('/').filter(Boolean);
    const base = segments[0] === 'raw' ? 1 : 0;
    const fullName = `${segments[base]}/${segments[base + 1]}`;
    this.calls.push(`manifest:${fullName}`);
    const manifestEntry = this.manifests.get(fullName);
    if (!manifestEntry) return { status: 404 };
    if (etag === manifestEntry.etag) return { status: 304, etag: manifestEntry.etag };
    return { status: 200, bytes: new TextEncoder().encode(manifestEntry.body), etag: manifestEntry.etag };
  }

  rawUrl(fullName: string, ref: string): string {
    return `https://raw.githubusercontent.com/${fullName}/${ref}/alri-opendocs.arod`;
  }
}

function engine(
  api: GitHubApi,
  docs: DocStore,
  intervalSeconds = 60,
  options: { requireOwnership?: boolean } = {},
): SyncEngine {
  return new SyncEngine({
    api,
    validator,
    docs,
    intervalSeconds,
    maxRepos: 100,
    ...options,
    now: () => new Date('2026-12-10T16:00:00.000Z'),
  });
}

describe('isIndexable', () => {
  it('rejects private, archived and disabled repositories', () => {
    expect(isIndexable(repo())).toBe(true);
    expect(isIndexable(repo({ private: true }))).toBe(false);
    expect(isIndexable(repo({ archived: true }))).toBe(false);
    expect(isIndexable(repo({ disabled: true }))).toBe(false);
    expect(isIndexable(repo({ visibility: 'internal' }))).toBe(false);
  });
});

describe('SyncEngine', () => {
  it('indexes only public manifests and pins them to the commit SHA', async () => {
    const api = new FakeApi(
      [
        repo(),
        repo({ name: 'secret', full_name: 'alrigroup/secret', private: true }),
        repo({ name: 'old', full_name: 'alrigroup/old', archived: true }),
        repo({ name: 'nomanifest', full_name: 'alrigroup/nomanifest' }),
      ],
      new Map([['alrigroup/example', { body: manifest(), etag: '"m1"' }]]),
    );

    const docs = new DocStore();
    const result = await engine(api, docs).run();
    const repositories = result.payload.divisions.flatMap((division) => division.repositories);

    expect(repositories).toHaveLength(1);
    expect(repositories[0]).toMatchObject({
      name: 'example',
      title: 'Example',
      division: 'ALRI Development',
      division_id: 'alri-development',
      team: 'Core Infrastructure',
      version: '1.2.0',
      ref: 'a'.repeat(40),
      doc_endpoint: '/arapi/opendocs/docs/alri-development/example',
    });
    expect(repositories[0]).not.toHaveProperty('arod_raw_url');
    expect(repositories[0].sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(repositories[0]).toMatchObject({
      lead: 'alexsanderalri',
      ownership_sha256: 'c'.repeat(64),
      docs_updated_at: '2026-12-10T11:00:00.000Z',
    });

    // The full document is cached and byte-identical to the manifest GitHub served.
    const cached = docs.get('alri-development', 'example');
    expect(cached).toBeDefined();
    expect(digest(cached!.json)).toBe(repositories[0].sha256);
    expect(JSON.parse(cached!.json).metadata.repository).toBe('example');

    expect(api.calls.some((call) => call.includes('alrigroup/secret'))).toBe(false);
    expect(api.calls.some((call) => call.includes('alrigroup/old'))).toBe(false);
    expect(result.stats).toMatchObject({ scanned: 4, indexed: 1, skipped: 3 });
  });

  it('rejects a manifest without a bound ownership record when enforcement is on', async () => {
    const document = JSON.parse(manifest()) as Record<string, unknown>;
    delete document.source;

    const api = new FakeApi(
      [repo()],
      new Map([['alrigroup/example', { body: JSON.stringify(document), etag: '"m1"' }]]),
    );
    const docs = new DocStore();
    const result = await engine(api, docs, 60, { requireOwnership: true }).run();

    expect(result.stats.errors).toBe(1);
    expect(result.payload.divisions).toHaveLength(0);
    expect(result.warnings[0]).toContain('no ownership record');
    expect(docs.count()).toBe(0);
  });

  it('indexes an unclaimed manifest when enforcement is off', async () => {
    const document = JSON.parse(manifest()) as Record<string, unknown>;
    delete document.source;

    const api = new FakeApi(
      [repo()],
      new Map([['alrigroup/example', { body: JSON.stringify(document), etag: '"m1"' }]]),
    );
    const result = await engine(api, new DocStore(), 60, { requireOwnership: false }).run();

    expect(result.stats.indexed).toBe(1);
    expect(result.payload.divisions[0].repositories[0]).toMatchObject({
      ownership_sha256: null,
      lead: 'alexsanderalri',
    });
  });

  it('reuses the cached entry and document on HTTP 304', async () => {
    const api = new FakeApi(
      [repo()],
      new Map([['alrigroup/example', { body: manifest(), etag: '"m1"' }]]),
    );
    const docs = new DocStore();
    const sync = engine(api, docs);

    const first = await sync.run();
    const second = await sync.run();

    expect(first.stats.indexed).toBe(1);
    expect(second.stats.unchanged).toBe(1);
    expect(second.payload.divisions[0].repositories[0].sha256).toBe(
      first.payload.divisions[0].repositories[0].sha256,
    );
    expect(docs.count()).toBe(1);
    // One unconditional download, then one conditional request answered with 304.
    expect(api.calls.filter((call) => call.startsWith('manifest:'))).toHaveLength(2);
  });

  it('rejects manifests that fail schema validation', async () => {
    const api = new FakeApi(
      [repo()],
      new Map([['alrigroup/example', { body: JSON.stringify({ schema_version: '1.1.0' }), etag: '"m1"' }]]),
    );

    const result = await engine(api, new DocStore()).run();
    expect(result.stats.errors).toBe(1);
    expect(result.payload.divisions).toHaveLength(0);
    expect(result.warnings[0]).toContain('invalid manifest');
  });

  it('rejects manifests that claim another repository', async () => {
    const api = new FakeApi(
      [repo()],
      new Map([
        ['alrigroup/example', { body: manifest({ metadata: { repository: 'other' } }), etag: '"m1"' }],
      ]),
    );

    const result = await engine(api, new DocStore()).run();
    expect(result.stats.errors).toBe(1);
    expect(result.warnings[0]).toContain('does not match');
  });

  it('rejects manifests whose division is not canonical', async () => {
    const api = new FakeApi(
      [repo()],
      new Map([
        ['alrigroup/example', { body: manifest({ metadata: { division: 'ALRI Developmnet' } }), etag: '"m1"' }],
      ]),
    );

    const result = await engine(api, new DocStore()).run();
    expect(result.stats.errors).toBe(1);
    expect(result.payload.divisions).toHaveLength(0);
  });

  it('orders divisions by the canonical registry', async () => {
    const api = new FakeApi(
      [repo(), repo({ name: 'game', full_name: 'alrigroup/game' })],
      new Map([
        ['alrigroup/example', { body: manifest(), etag: '"m1"' }],
        [
          'alrigroup/game',
          { body: manifest({ metadata: { repository: 'game', division: 'ALRI Games' } }), etag: '"m2"' },
        ],
      ]),
    );

    const result = await engine(api, new DocStore()).run();
    expect(result.payload.divisions.map((division) => division.name)).toEqual([
      'ALRI Development',
      'ALRI Games',
    ]);
  });
});

describe('CircuitBreaker', () => {
  it('opens after the threshold and recovers after the cooldown', () => {
    let clock = 0;
    const breaker = new CircuitBreaker(2, 1_000, () => clock);

    expect(breaker.state).toBe('CLOSED');
    breaker.recordFailure();
    expect(breaker.state).toBe('CLOSED');
    breaker.recordFailure();
    expect(breaker.state).toBe('OPEN');
    expect(breaker.allow()).toBe(false);

    clock = 1_001;
    expect(breaker.state).toBe('HALF_OPEN');
    expect(breaker.allow()).toBe(true);

    breaker.recordSuccess();
    expect(breaker.state).toBe('CLOSED');
  });
});
