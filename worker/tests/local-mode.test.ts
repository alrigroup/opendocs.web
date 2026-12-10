/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { GITHUB_ENDPOINTS, GitHubClient, normalizeEndpoints } from '../src/githubApi.js';

const LOCAL = 'http://127.0.0.1:9681';

function client(endpoints = normalizeEndpoints({ api: LOCAL, raw: `${LOCAL}/raw`, local: true })) {
  return new GitHubClient({ org: 'alrigroup', timeoutMs: 1_000, endpoints });
}

describe('local simulator endpoints', () => {
  it('keeps the official GitHub origins by default', () => {
    expect(GITHUB_ENDPOINTS).toEqual({
      api: 'https://api.github.com',
      raw: 'https://raw.githubusercontent.com',
      local: false,
    });
    expect(normalizeEndpoints(GITHUB_ENDPOINTS)).toEqual(GITHUB_ENDPOINTS);
  });

  it('accepts loopback http origins in local mode', () => {
    expect(normalizeEndpoints({ api: LOCAL, raw: `${LOCAL}/raw`, local: true })).toEqual({
      api: LOCAL,
      raw: `${LOCAL}/raw`,
      local: true,
    });
  });

  it('rejects non-loopback, https or query-carrying local origins', () => {
    expect(() => normalizeEndpoints({ api: 'http://10.0.0.5:9681', raw: `${LOCAL}/raw`, local: true })).toThrow();
    expect(() => normalizeEndpoints({ api: 'https://127.0.0.1:9681', raw: `${LOCAL}/raw`, local: true })).toThrow();
    expect(() =>
      normalizeEndpoints({ api: LOCAL, raw: `${LOCAL}/raw?x=1`, local: true }),
    ).toThrow();
    expect(() =>
      normalizeEndpoints({ api: LOCAL, raw: `${LOCAL}/raw#fragment`, local: true }),
    ).toThrow();
  });

  it('refuses to impersonate GitHub outside local mode', () => {
    expect(() =>
      normalizeEndpoints({ api: 'https://api.github.com.evil.test', raw: 'https://raw.githubusercontent.com', local: false }),
    ).toThrow();
    expect(() =>
      normalizeEndpoints({ api: LOCAL, raw: `${LOCAL}/raw`, local: false }),
    ).toThrow();
  });

  it('builds raw URLs against the configured origin', () => {
    expect(client().rawUrl('alrigroup/opendocs.web', 'a'.repeat(40))).toBe(
      `${LOCAL}/raw/alrigroup/opendocs.web/${'a'.repeat(40)}/alri-opendocs.arod`,
    );
    expect(client().rawUrl('alrigroup/opendocs.web', 'feat/docs')).toBe(
      `${LOCAL}/raw/alrigroup/opendocs.web/feat/docs/alri-opendocs.arod`,
    );
    expect(() => client().rawUrl('alrigroup/opendocs.web', '../escape')).toThrow();
    expect(() => client().rawUrl('not a repo', 'main')).toThrow();
  });

  it('rejects manifests outside the configured raw origin', async () => {
    await expect(client().fetchManifest('https://raw.githubusercontent.com/a/b/main/alri-opendocs.arod')).rejects.toThrow(
      /untrusted host/,
    );
    await expect(client().fetchManifest('http://127.0.0.1:9999/raw/a/b/main/alri-opendocs.arod')).rejects.toThrow(
      /untrusted host/,
    );
  });
});

describe('local mode configuration', () => {
  it('requires the explicit opt-in flag', () => {
    expect(() => loadConfig({ OPENDOCS_LOCAL_GITHUB_URL: LOCAL })).toThrow(/ALLOW_LOCAL_SOURCE/);
  });

  it('rejects non-loopback and https local origins', () => {
    const base = { OPENDOCS_ALLOW_LOCAL_SOURCE: '1' };
    expect(() => loadConfig({ ...base, OPENDOCS_LOCAL_GITHUB_URL: 'http://10.0.0.5:9681' })).toThrow(/loopback/);
    expect(() => loadConfig({ ...base, OPENDOCS_LOCAL_GITHUB_URL: 'https://127.0.0.1:9681' })).toThrow(/http/);
    expect(() => loadConfig({ ...base, OPENDOCS_LOCAL_GITHUB_URL: `${LOCAL}/raw` })).toThrow(/bare origin/);
    expect(() => loadConfig({ ...base, OPENDOCS_LOCAL_GITHUB_URL: 'not-a-url' })).toThrow(/absolute URL/);
  });

  it('derives both endpoints from a single loopback origin', () => {
    const config = loadConfig({
      OPENDOCS_ALLOW_LOCAL_SOURCE: '1',
      OPENDOCS_LOCAL_GITHUB_URL: LOCAL,
    });

    expect(config.endpoints).toEqual({ api: LOCAL, raw: `${LOCAL}/raw`, local: true });
    expect(config.token).toBeUndefined();
  });

  it('defaults to live GitHub when no local origin is provided', () => {
    expect(loadConfig({}).endpoints).toEqual(GITHUB_ENDPOINTS);
  });
});
