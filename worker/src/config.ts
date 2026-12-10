/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GITHUB_ENDPOINTS, type GitHubEndpoints } from './githubApi.js';

export interface WorkerConfig {
  host: '127.0.0.1';
  port: number;
  org: string;
  token: string | undefined;
  intervalMs: number;
  dataDir: string;
  schemaDir: string;
  requestTimeoutMs: number;
  maxRepos: number;
  /** Enforcement switch for alri-responsibility.arord; off only during migration. */
  requireOwnership: boolean;
  endpoints: GitHubEndpoints;
}

const MIN_INTERVAL_MS = 30_000;
const MAX_INTERVAL_MS = 24 * 60 * 60 * 1000;

/** Loads and validates worker configuration. Fails fast on unsafe values. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): WorkerConfig {
  const port = parseInteger(env.OPENDOCS_PORT, 9680, 1, 65535, 'OPENDOCS_PORT');
  const intervalMs = parseInteger(
    env.OPENDOCS_SYNC_INTERVAL_MS,
    60_000,
    MIN_INTERVAL_MS,
    MAX_INTERVAL_MS,
    'OPENDOCS_SYNC_INTERVAL_MS',
  );
  const requestTimeoutMs = parseInteger(env.OPENDOCS_REQUEST_TIMEOUT_MS, 10_000, 1_000, 60_000, 'OPENDOCS_REQUEST_TIMEOUT_MS');
  const maxRepos = parseInteger(env.OPENDOCS_MAX_REPOS, 200, 1, 1_000, 'OPENDOCS_MAX_REPOS');
  const requireOwnership = parseBoolean(env.OPENDOCS_REQUIRE_OWNERSHIP, true, 'OPENDOCS_REQUIRE_OWNERSHIP');

  const org = (env.OPENDOCS_ORG ?? 'alrigroup').trim();
  if (!/^[A-Za-z0-9-]{1,39}$/.test(org)) {
    throw new Error('OPENDOCS_ORG must be a valid GitHub organization slug.');
  }

  const token = env.OPENDOCS_GITHUB_TOKEN?.trim();
  if (token !== undefined && token.length > 0 && !/^[A-Za-z0-9_]{20,255}$/.test(token)) {
    throw new Error('OPENDOCS_GITHUB_TOKEN is malformed.');
  }

  return {
    host: '127.0.0.1',
    port,
    org,
    token: token && token.length > 0 ? token : undefined,
    intervalMs,
    dataDir: resolve(env.OPENDOCS_DATA_DIR ?? 'data'),
    schemaDir: resolve(env.OPENDOCS_SCHEMA_DIR ?? fileURLToPath(new URL('../schema', import.meta.url))),
    requestTimeoutMs,
    maxRepos,
    requireOwnership,
    endpoints: resolveEndpoints(env),
  };
}

/**
 * Local simulators are opt-in and loopback-only. `OPENDOCS_LOCAL_GITHUB_URL` must be a bare
 * http origin (for example `http://127.0.0.1:9681`) and additionally require
 * `OPENDOCS_ALLOW_LOCAL_SOURCE=1`, so a stray environment variable can never redirect the
 * worker away from GitHub in a deployed bundle.
 */
function resolveEndpoints(env: NodeJS.ProcessEnv): GitHubEndpoints {
  const raw = env.OPENDOCS_LOCAL_GITHUB_URL?.trim();
  if (!raw) return GITHUB_ENDPOINTS;

  if (env.OPENDOCS_ALLOW_LOCAL_SOURCE !== '1') {
    throw new Error('OPENDOCS_LOCAL_GITHUB_URL requires OPENDOCS_ALLOW_LOCAL_SOURCE=1.');
  }

  let origin: URL;
  try {
    origin = new URL(raw);
  } catch {
    throw new Error('OPENDOCS_LOCAL_GITHUB_URL must be an absolute URL.');
  }

  if (origin.protocol !== 'http:') {
    throw new Error('OPENDOCS_LOCAL_GITHUB_URL must use http.');
  }
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname)) {
    throw new Error('OPENDOCS_LOCAL_GITHUB_URL must point at the loopback interface.');
  }
  if (origin.pathname !== '/' || origin.search || origin.hash) {
    throw new Error('OPENDOCS_LOCAL_GITHUB_URL must be a bare origin without a path.');
  }

  return {
    api: origin.origin,
    raw: `${origin.origin}/raw`,
    local: true,
  };
}

function parseInteger(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
  name: string,
): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  if (!/^\d+$/.test(raw.trim())) {
    throw new Error(`${name} must be a positive integer.`);
  }
  const value = Number.parseInt(raw, 10);
  if (value < min || value > max) {
    throw new Error(`${name} must be between ${min} and ${max}.`);
  }
  return value;
}

/** Accepts only the documented spellings, so a typo cannot silently disable a gate. */
function parseBoolean(raw: string | undefined, fallback: boolean, name: string): boolean {
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = raw.trim().toLowerCase();
  if (value === '1' || value === 'true' || value === 'yes') return true;
  if (value === '0' || value === 'false' || value === 'no') return false;
  throw new Error(`${name} must be one of: 1, 0, true, false, yes, no.`);
}
