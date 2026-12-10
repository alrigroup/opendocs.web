/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

const API_HOST = 'api.github.com';
const RAW_HOST = 'raw.githubusercontent.com';
const MAX_MANIFEST_BYTES = 5 * 1024 * 1024;
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]']);

export interface GitHubEndpoints {
  /** Origin of the REST API, e.g. `https://api.github.com`. */
  api: string;
  /** Origin that serves raw file bytes, e.g. `https://raw.githubusercontent.com`. */
  raw: string;
  /** True when both origins point at a loopback simulator. */
  local: boolean;
}

export interface GitHubRepo {
  name: string;
  full_name: string;
  private: boolean;
  archived: boolean;
  disabled?: boolean;
  visibility?: string;
  default_branch: string;
  description: string | null;
  html_url: string;
  pushed_at: string | null;
}

export interface GitHubRef {
  object: { sha: string; type: string };
}

export interface JsonResponse<T> {
  status: number;
  data?: T;
  etag?: string;
}

export interface BinaryResponse {
  status: number;
  bytes?: Uint8Array;
  etag?: string;
}

export interface GitHubApi {
  listOrgRepos(page: number, perPage: number, etag?: string): Promise<JsonResponse<GitHubRepo[]>>;
  getBranchHead(fullName: string, branch: string): Promise<JsonResponse<GitHubRef>>;
  fetchManifest(url: string, etag?: string): Promise<BinaryResponse>;
  /** Builds the raw manifest URL for a repository at a given ref. */
  rawUrl(fullName: string, ref: string, file?: string): string;
}

export const GITHUB_ENDPOINTS: GitHubEndpoints = {
  api: `https://${API_HOST}`,
  raw: `https://${RAW_HOST}`,
  local: false,
};

export class GitHubRateLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GitHubRateLimitError';
  }
}

export class GitHubHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'GitHubHttpError';
  }
}

interface ClientOptions {
  org: string;
  token?: string;
  timeoutMs: number;
  userAgent?: string;
  /** Loopback simulator endpoints; defaults to the public GitHub origins. */
  endpoints?: GitHubEndpoints;
}

/** Minimal, SSRF-resistant GitHub client (api.github.com + raw.githubusercontent.com only). */
export class GitHubClient implements GitHubApi {
  private readonly org: string;
  private readonly token?: string;
  private readonly timeoutMs: number;
  private readonly userAgent: string;
  private readonly endpoints: GitHubEndpoints;

  constructor(options: ClientOptions) {
    if (!/^[A-Za-z0-9-]{1,39}$/.test(options.org)) {
      throw new Error('Invalid organization slug.');
    }
    this.org = options.org;
    this.token = options.token;
    this.timeoutMs = options.timeoutMs;
    this.userAgent = options.userAgent ?? 'alrigroup-opendocs-worker';
    this.endpoints = normalizeEndpoints(options.endpoints ?? GITHUB_ENDPOINTS);
  }

  rawUrl(fullName: string, ref: string, file = 'alri-opendocs.arod'): string {
    const [owner, name] = assertFullName(fullName);
    const segments = ref.split('/');
    const safeRef =
      ref.length <= 255 &&
      segments.every((segment) => /^[A-Za-z0-9._-]{1,255}$/.test(segment) && segment !== '.' && segment !== '..');
    if (!safeRef) throw new Error('Invalid ref.');
    if (!/^[A-Za-z0-9._-]{1,128}$/.test(file)) throw new Error('Invalid file name.');
    return `${this.endpoints.raw}/${owner}/${name}/${segments.map(encodeURIComponent).join('/')}/${file}`;
  }

  async listOrgRepos(page: number, perPage: number, etag?: string): Promise<JsonResponse<GitHubRepo[]>> {
    if (!Number.isInteger(page) || page < 1) throw new Error('Invalid page');
    if (!Number.isInteger(perPage) || perPage < 1 || perPage > 100) throw new Error('Invalid per_page');

    const path = `/orgs/${encodeURIComponent(this.org)}/repos?per_page=${perPage}&page=${page}&type=public`;
    return this.getJson<GitHubRepo[]>(path, etag);
  }

  async getBranchHead(fullName: string, branch: string): Promise<JsonResponse<GitHubRef>> {
    const [owner, name] = assertFullName(fullName);
    const path = `/repos/${owner}/${name}/git/ref/heads/${encodeURIComponent(branch)}`;
    return this.getJson<GitHubRef>(path);
  }

  async fetchManifest(url: string, etag?: string): Promise<BinaryResponse> {
    const parsed = new URL(url);
    const base = new URL(this.endpoints.raw);
    const basePath = trimSlash(base.pathname);
    const trusted = parsed.origin === base.origin && parsed.pathname.startsWith(`${basePath}/`);
    if (!trusted || (!this.endpoints.local && parsed.protocol !== 'https:')) {
      throw new Error(`Refusing to fetch manifest from untrusted host: ${parsed.origin}`);
    }

    const headers: Record<string, string> = {
      'User-Agent': this.userAgent,
      Accept: 'application/json',
    };
    if (etag) headers['If-None-Match'] = etag;

    const response = await this.request(parsed.toString(), headers);
    if (response.status === 304) {
      return { status: 304, etag: response.headers.get('etag') ?? etag };
    }
    if (response.status !== 200) {
      return { status: response.status };
    }

    const declaredLength = response.headers.get('content-length');
    if (declaredLength && Number.parseInt(declaredLength, 10) > MAX_MANIFEST_BYTES) {
      throw new GitHubHttpError(413, 'Manifest exceeds the 5 MiB limit.');
    }

    const buffer = new Uint8Array(await response.arrayBuffer());
    if (buffer.byteLength > MAX_MANIFEST_BYTES) {
      throw new GitHubHttpError(413, 'Manifest exceeds the 5 MiB limit.');
    }
    return { status: 200, bytes: buffer, etag: response.headers.get('etag') ?? undefined };
  }

  private async getJson<T>(path: string, etag?: string): Promise<JsonResponse<T>> {
    const url = new URL(`${this.endpoints.api}${path}`);
    const base = new URL(this.endpoints.api);
    if (url.origin !== base.origin || !url.pathname.startsWith('/')) {
      throw new Error('Refusing to call an untrusted host.');
    }
    if (!this.endpoints.local && (url.protocol !== 'https:' || url.hostname !== API_HOST)) {
      throw new Error('Refusing to call a non-GitHub host.');
    }

    const headers: Record<string, string> = {
      'User-Agent': this.userAgent,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (etag) headers['If-None-Match'] = etag;

    const response = await this.request(url.toString(), headers);
    if (response.status === 304) {
      return { status: 304, etag: response.headers.get('etag') ?? etag };
    }

    this.assertNotRateLimited(response);
    if (!response.ok) {
      return { status: response.status };
    }

    return {
      status: response.status,
      data: (await response.json()) as T,
      etag: response.headers.get('etag') ?? undefined,
    };
  }

  private assertNotRateLimited(response: Response): void {
    const remaining = response.headers.get('x-ratelimit-remaining');
    if ((response.status === 403 || response.status === 429) && remaining === '0') {
      const reset = response.headers.get('x-ratelimit-reset');
      throw new GitHubRateLimitError(
        `GitHub rate limit exhausted; resets at ${reset ? new Date(Number(reset) * 1000).toISOString() : 'unknown'}.`,
      );
    }
  }

  private async request(url: string, headers: Record<string, string>): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(url, { headers, signal: controller.signal, redirect: 'error' });
      return response;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new GitHubHttpError(408, 'GitHub request timed out.');
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }
}

function assertFullName(fullName: string): [string, string] {
  const match = /^(?<owner>[A-Za-z0-9-]+)\/(?<name>[A-Za-z0-9._-]+)$/.exec(fullName);
  if (!match?.groups) throw new Error(`Invalid repository full name: ${fullName}`);
  return [match.groups.owner, match.groups.name];
}

function trimSlash(pathname: string): string {
  return pathname === '/' ? '' : pathname.replace(/\/+$/, '');
}

/**
 * A local simulator is only accepted over plain HTTP on the loopback interface.
 * Anything else must be the real, TLS-protected GitHub origins.
 */
export function normalizeEndpoints(endpoints: GitHubEndpoints): GitHubEndpoints {
  const api = new URL(endpoints.api);
  const raw = new URL(endpoints.raw);

  if (endpoints.local) {
    for (const url of [api, raw]) {
      if (url.protocol !== 'http:' || !LOOPBACK.has(url.hostname)) {
        throw new Error('Local GitHub endpoints must use http on the loopback interface.');
      }
      if (url.search || url.hash || !/^[A-Za-z0-9._/-]*$/.test(url.pathname)) {
        throw new Error('Local GitHub endpoints must not carry a query, fragment or unsafe path.');
      }
    }
    return {
      api: `${api.origin}${trimSlash(api.pathname)}`,
      raw: `${raw.origin}${trimSlash(raw.pathname)}`,
      local: true,
    };
  }

  if (api.origin !== `https://${API_HOST}` || raw.origin !== `https://${RAW_HOST}`) {
    throw new Error('Only the official GitHub origins are allowed outside local mode.');
  }
  return { api: `https://${API_HOST}`, raw: `https://${RAW_HOST}`, local: false };
}
