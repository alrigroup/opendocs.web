/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { IndexStore } from '../src/indexStore.js';
import { redact, redactContext } from '../src/logger.js';
import { createApiServer } from '../src/server.js';
import type { IndexPayload } from '../src/types.js';

function payload(): IndexPayload {
  return {
    schema_version: '1.0.0',
    generated_at: '2026-12-10T16:00:00.000Z',
    sync_interval_seconds: 30,
    divisions: [
      {
        id: 'alri-development',
        name: 'ALRI Development',
        repositories: [
          {
            name: 'example',
            full_name: 'alrigroup/example',
            division: 'ALRI Development',
            division_id: 'alri-development',
            team: 'Core',
            version: '1.0.0',
            license: 'ARGLP',
            status: 'stable',
            default_branch: 'main',
            github_url: 'https://github.com/alrigroup/example',
            arod_raw_url: 'https://raw.githubusercontent.com/alrigroup/example/deadbeef/alri-opendocs.arod',
            sha256: 'a'.repeat(64),
            ref: 'deadbeef',
            updated_at: '2026-12-10T12:00:00.000Z',
          },
        ],
      },
    ],
  };
}

const store = new IndexStore();
store.update(payload());

const server = createApiServer(store, {
  host: '127.0.0.1',
  port: 0,
  health: () => ({
    status: 'ok',
    last_sync_at: '2026-12-10T16:00:00.000Z',
    last_sync_status: 'success',
    circuit_breaker: 'CLOSED',
    indexed_repos: 1,
  }),
});

let baseUrl = '';
const ready = new Promise<void>((resolve) => {
  server.listen(0, '127.0.0.1', () => {
    const address = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
    resolve();
  });
});

afterAll(() => {
  server.close();
});

describe('internal API', () => {
  it('serves the index with security headers and a strong ETag', async () => {
    await ready;
    const response = await fetch(`${baseUrl}/arapi/opendocs/index.json`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('cache-control')).toBe('public, max-age=15');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('etag')).toMatch(/^"[a-f0-9]{64}"$/);

    const body = (await response.json()) as IndexPayload;
    expect(body.divisions[0].repositories[0].name).toBe('example');
  });

  it('returns 304 when If-None-Match matches', async () => {
    await ready;
    const first = await fetch(`${baseUrl}/arapi/opendocs/index.json`);
    const etag = first.headers.get('etag');
    const second = await fetch(`${baseUrl}/arapi/opendocs/index.json`, {
      headers: { 'If-None-Match': etag ?? '' },
    });

    expect(second.status).toBe(304);
    expect(await second.text()).toBe('');
  });

  it('serves health without caching', async () => {
    await ready;
    const response = await fetch(`${baseUrl}/arapi/opendocs/health`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toMatchObject({ status: 'ok', indexed_repos: 1 });
  });

  it('rejects unknown routes and unsafe methods', async () => {
    await ready;
    expect((await fetch(`${baseUrl}/arapi/opendocs/secrets`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/arapi/opendocs/index.json`, { method: 'POST' })).status).toBe(405);
  });
});

describe('IndexStore', () => {
  it('persists and reloads atomically with a stable ETag', () => {
    const directory = mkdtempSync(join(tmpdir(), 'opendocs-store-'));
    const path = join(directory, 'index.json');
    const first = new IndexStore();
    first.update(payload());
    first.persist(path);

    const second = new IndexStore();
    expect(second.load(path)).toBe(true);
    expect(second.getEtag()).toBe(first.getEtag());
    expect(second.getRepositoryCount()).toBe(1);

    writeFileSync(path, '{ broken', 'utf8');
    const third = new IndexStore();
    expect(third.load(path)).toBe(false);
    expect(third.isReady()).toBe(false);

    rmSync(directory, { recursive: true, force: true });
  });
});

describe('configuration and log hygiene', () => {
  it('applies safe defaults', () => {
    const config = loadConfig({});
    expect(config).toMatchObject({
      host: '127.0.0.1',
      port: 9680,
      org: 'alrigroup',
      intervalMs: 30_000,
      maxRepos: 200,
    });
    expect(config.token).toBeUndefined();
  });

  it('rejects unsafe or malformed values', () => {
    expect(() => loadConfig({ OPENDOCS_PORT: '70000' })).toThrow();
    expect(() => loadConfig({ OPENDOCS_SYNC_INTERVAL_MS: '1000' })).toThrow();
    expect(() => loadConfig({ OPENDOCS_GITHUB_TOKEN: 'bad token!' })).toThrow();
    expect(() => loadConfig({ OPENDOCS_ORG: '../etc' })).toThrow();
  });

  it('redacts secrets from log context', () => {
    expect(redact('abcdef123456')).toBe('abcdef…redacted');
    expect(redact('short')).toBe('***');
    expect(redactContext({ authorization: 'abcdef123456', repo: 'x' })).toEqual({
      authorization: 'abcdef…redacted',
      repo: 'x',
    });
  });
});
