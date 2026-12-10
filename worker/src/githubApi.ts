/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

const API_HOST = 'api.github.com';
const RAW_HOST = 'raw.githubusercontent.com';
const MAX_MANIFEST_BYTES = 5 * 1024 * 1024;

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
}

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
}

/** Minimal, SSRF-resistant GitHub client (api.github.com + raw.githubusercontent.com only). */
export class GitHubClient implements GitHubApi {
  private readonly org: string;
  private readonly token?: string;
  private readonly timeoutMs: number;
  private readonly userAgent: string;

  constructor(options: ClientOptions) {
    if (!/^[A-Za-z0-9-]{1,39}$/.test(options.org)) {
      throw new Error('Invalid organization slug.');
    }
    this.org = options.org;
    this.token = options.token;
    this.timeoutMs = options.timeoutMs;
    this.userAgent = options.userAgent ?? 'alrigroup-opendocs-worker';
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
    if (parsed.protocol !== 'https:' || parsed.hostname !== RAW_HOST) {
      throw new Error(`Refusing to fetch manifest from untrusted host: ${parsed.hostname}`);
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
    const url = new URL(`https://${API_HOST}${path}`);
    if (url.protocol !== 'https:' || url.hostname !== API_HOST) {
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
