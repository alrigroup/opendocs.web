/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { DocStore, digest } from '../src/docStore.js';
import { IndexStore } from '../src/indexStore.js';
import { redact, redactContext } from '../src/logger.js';
import { createApiServer } from '../src/server.js';
import type { IndexPayload } from '../src/types.js';

const DOCUMENT_JSON = JSON.stringify({
  schema_version: '1.1.0',
  metadata: {
    repository: 'example',
    title: 'Example',
    division: 'ALRI Development',
    team: 'Core',
    version: '1.0.0',
    license: 'ARGLP',
    status: 'stable',
    updated_at: '2026-12-10T12:00:00.000Z',
    tags: [],
  },
  executive_summary: 'Summary.',
  chapters: [],
});
const DOCUMENT_SHA = digest(DOCUMENT_JSON);

function payload(): IndexPayload {
  return {
    schema_version: '1.0.0',
    generated_at: '2026-12-10T16:00:00.000Z',
    sync_interval_seconds: 60,
    divisions: [
      {
        id: 'alri-development',
        name: 'ALRI Development',
        repositories: [
          {
            name: 'example',
            full_name: 'alrigroup/example',
            title: 'Example',
            division: 'ALRI Development',
            division_id: 'alri-development',
            team: 'Core',
            version: '1.0.0',
            license: 'ARGLP',
            status: 'stable',
            github_url: 'https://github.com/alrigroup/example',
            doc_endpoint: '/arapi/opendocs/docs/alri-development/example',
            sha256: DOCUMENT_SHA,
            ref: 'deadbeef',
            updated_at: '2026-12-10T12:00:00.000Z',
            lead: 'alexsanderalri',
            ownership_sha256: 'c'.repeat(64),
            docs_updated_at: '2026-12-10T11:00:00.000Z',
          },
        ],
      },
    ],
  };
}

const store = new IndexStore();
store.update(payload());

const docs = new DocStore();
docs.put({
  division_id: 'alri-development',
  name: 'example',
  sha256: DOCUMENT_SHA,
  json: DOCUMENT_JSON,
  size: Buffer.byteLength(DOCUMENT_JSON),
  fetched_at: '2026-12-10T16:00:00.000Z',
});

const server = createApiServer(store, docs, {
  host: '127.0.0.1',
  port: 0,
  health: () => ({
    status: 'ok',
    last_sync_at: '2026-12-10T16:00:00.000Z',
    last_sync_status: 'success',
    sync_interval_seconds: 60,
    circuit_breaker: 'CLOSED',
    indexed_repos: 1,
    cached_docs_count: 1,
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
  it('serves a lightweight index with doc endpoints and no raw URLs', async () => {
    await ready;
    const response = await fetch(`${baseUrl}/arapi/opendocs/index.json`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('cache-control')).toBe('public, max-age=15');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('etag')).toMatch(/^"[a-f0-9]{64}"$/);

    const body = (await response.json()) as IndexPayload & { divisions: Array<{ repositories: Array<Record<string, unknown>> }> };
    const entry = body.divisions[0].repositories[0];
    expect(entry.name).toBe('example');
    expect(entry.title).toBe('Example');
    expect(entry.doc_endpoint).toBe('/arapi/opendocs/docs/alri-development/example');
    expect(entry).not.toHaveProperty('arod_raw_url');
    expect(JSON.stringify(body)).not.toContain('raw.githubusercontent.com');
  });

  it('returns 304 for the index when If-None-Match matches', async () => {
    await ready;
    const first = await fetch(`${baseUrl}/arapi/opendocs/index.json`);
    const etag = first.headers.get('etag');
    const second = await fetch(`${baseUrl}/arapi/opendocs/index.json`, {
      headers: { 'If-None-Match': etag ?? '' },
    });

    expect(second.status).toBe(304);
    expect(await second.text()).toBe('');
  });

  it('serves the pre-processed document with its digest as ETag', async () => {
    await ready;
    const response = await fetch(`${baseUrl}/arapi/opendocs/docs/alri-development/example`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    expect(response.headers.get('cache-control')).toBe('public, max-age=30');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('etag')).toBe(`"${DOCUMENT_SHA}"`);

    const body = await response.text();
    expect(digest(body)).toBe(DOCUMENT_SHA);
    expect(JSON.parse(body)).toMatchObject({ schema_version: '1.1.0' });
  });

  it('returns 304 for a document when If-None-Match matches', async () => {
    await ready;
    const response = await fetch(`${baseUrl}/arapi/opendocs/docs/alri-development/example`, {
      headers: { 'If-None-Match': `"${DOCUMENT_SHA}"` },
    });

    expect(response.status).toBe(304);
    expect(await response.text()).toBe('');
  });

  it('rejects unknown documents and unsafe slugs with 404', async () => {
    await ready;
    const paths = [
      '/arapi/opendocs/docs/alri-development/missing',
      '/arapi/opendocs/docs/alri-games/example',
      '/arapi/opendocs/docs/ALRI-Development/example',
      '/arapi/opendocs/docs/alri-development/..%2F..%2Fetc%2Fpasswd',
      '/arapi/opendocs/docs/alri-development/..',
      '/arapi/opendocs/docs/alri-development',
      '/arapi/opendocs/docs/alri-development/example/extra',
    ];

    for (const path of paths) {
      const response = await fetch(`${baseUrl}${path}`);
      expect(response.status, path).toBe(404);
    }
  });

  it('serves health without caching', async () => {
    await ready;
    const response = await fetch(`${baseUrl}/arapi/opendocs/health`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    await expect(response.json()).resolves.toMatchObject({
      status: 'ok',
      sync_interval_seconds: 60,
      indexed_repos: 1,
      cached_docs_count: 1,
    });
  });

  it('rejects unknown routes and unsafe methods', async () => {
    await ready;
    expect((await fetch(`${baseUrl}/arapi/opendocs/secrets`)).status).toBe(404);
    expect((await fetch(`${baseUrl}/arapi/opendocs/index.json`, { method: 'POST' })).status).toBe(405);
    expect(
      (await fetch(`${baseUrl}/arapi/opendocs/docs/alri-development/example`, { method: 'DELETE' })).status,
    ).toBe(405);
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

describe('DocStore', () => {
  it('persists documents atomically and restores only matching digests', () => {
    const directory = mkdtempSync(join(tmpdir(), 'opendocs-docs-'));
    const docsDir = join(directory, 'docs');

    const first = new DocStore();
    first.put({
      division_id: 'alri-development',
      name: 'example',
      sha256: DOCUMENT_SHA,
      json: DOCUMENT_JSON,
      size: Buffer.byteLength(DOCUMENT_JSON),
      fetched_at: '2026-12-10T16:00:00.000Z',
    });
    first.persist(docsDir);

    const expected = new Map([[DocStore.key('alri-development', 'example'), DOCUMENT_SHA]]);

    const second = new DocStore();
    expect(second.load(docsDir, expected)).toBe(1);
    expect(second.get('alri-development', 'example')?.json).toBe(DOCUMENT_JSON);

    // A stale digest must drop the cached file instead of serving it.
    const third = new DocStore();
    expect(third.load(docsDir, new Map([[DocStore.key('alri-development', 'example'), 'b'.repeat(64)]]))).toBe(0);
    expect(third.get('alri-development', 'example')).toBeUndefined();

    rmSync(directory, { recursive: true, force: true });
  });

  it('prunes documents that left the index', () => {
    const directory = mkdtempSync(join(tmpdir(), 'opendocs-prune-'));
    const docsDir = join(directory, 'docs');
    const store_ = new DocStore();
    store_.put({
      division_id: 'alri-development',
      name: 'example',
      sha256: DOCUMENT_SHA,
      json: DOCUMENT_JSON,
      size: Buffer.byteLength(DOCUMENT_JSON),
      fetched_at: '2026-12-10T16:00:00.000Z',
    });
    store_.persist(docsDir);

    store_.retain(new Set());
    store_.persist(docsDir);

    const reloaded = new DocStore();
    expect(reloaded.load(docsDir, new Map())).toBe(0);

    rmSync(directory, { recursive: true, force: true });
  });
});

describe('configuration and log hygiene', () => {
  it('applies safe defaults with a 60-second interval', () => {
    const dataDir = mkdtempSync(join(tmpdir(), 'opendocs-defaults-'));
    const config = loadConfig({ OPENDOCS_DATA_DIR: dataDir });
    expect(config).toMatchObject({
      host: '127.0.0.1',
      port: 9680,
      org: 'alrigroup',
      intervalMs: 60_000,
      maxRepos: 200,
    });
    expect(config.token).toBeUndefined();
    rmSync(dataDir, { recursive: true, force: true });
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
