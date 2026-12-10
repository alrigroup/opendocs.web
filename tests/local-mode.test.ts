/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fetchVerifiedDocument } from '../src/services/opendocsClient';
import type { IndexRepository } from '../src/types/arod';
import { isManifestUrl, isSafeImage, isSafeLink, localDocsOrigin } from '../src/utils/sanitize';

const MANIFEST = JSON.stringify({
  schema_version: '1.0.0',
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
  chapters: [
    {
      id: 'chapter',
      order: 1,
      title: 'Chapter',
      sections: [
        { id: 'section', order: 1, title: 'Section', blocks: [{ type: 'paragraph', text: 'Hi.' }] },
      ],
    },
  ],
});

let server: Server;
let origin = '';
let manifestUrl = '';

beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url?.endsWith('/alri-opendocs.arod')) {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(MANIFEST);
      return;
    }
    response.writeHead(404);
    response.end();
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  origin = `http://127.0.0.1:${port}`;
  manifestUrl = `${origin}/raw/alrigroup/example/${'a'.repeat(40)}/alri-opendocs.arod`;
});

afterAll(() => {
  server.close();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function entry(sha256: string): IndexRepository {
  return {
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
    arod_raw_url: manifestUrl,
    sha256,
    ref: 'a'.repeat(40),
    updated_at: '2026-12-10T12:00:00.000Z',
  };
}

describe('local demo allowlist', () => {
  it('is disabled unless VITE_LOCAL_DOCS is enabled', () => {
    expect(localDocsOrigin()).toBeNull();
    expect(isManifestUrl(manifestUrl)).toBe(false);
    expect(isSafeImage('http://127.0.0.1:9681/raw/a/b/main/diagram.png')).toBe(false);
    expect(isSafeLink('http://127.0.0.1:9681/raw/a/b/main/doc.md')).toBe(false);
  });

  it('accepts only the configured loopback origin when enabled', () => {
    vi.stubEnv('VITE_LOCAL_DOCS', '1');
    vi.stubEnv('VITE_LOCAL_DOCS_ORIGIN', 'http://127.0.0.1:9681');

    expect(localDocsOrigin()).toBe('http://127.0.0.1:9681');
    expect(isManifestUrl('http://127.0.0.1:9681/raw/alrigroup/example/main/alri-opendocs.arod')).toBe(true);
    expect(isManifestUrl('http://127.0.0.1:9999/raw/alrigroup/example/main/alri-opendocs.arod')).toBe(false);
    expect(isManifestUrl('http://192.168.0.10:9681/raw/x/y/main/alri-opendocs.arod')).toBe(false);

    expect(isSafeImage('http://127.0.0.1:9681/raw/a/b/main/diagram.png')).toBe(true);
    expect(isSafeImage('http://127.0.0.1:9681/raw/a/b/main/diagram.exe')).toBe(false);
    expect(isSafeLink('http://127.0.0.1:9681/raw/a/b/main/doc.md')).toBe(true);

    // Production hosts keep working and remote hosts stay blocked.
    expect(isManifestUrl('https://raw.githubusercontent.com/a/b/main/alri-opendocs.arod')).toBe(true);
    expect(isManifestUrl('https://evil.example.com/raw/x.arod')).toBe(false);
  });

  it('ignores a configured origin that is not loopback', () => {
    vi.stubEnv('VITE_LOCAL_DOCS', '1');
    vi.stubEnv('VITE_LOCAL_DOCS_ORIGIN', 'http://evil.example.com:9681');
    expect(localDocsOrigin()).toBe('http://127.0.0.1:9681');
  });

  it('verifies a manifest served over the loopback simulator', async () => {
    vi.stubEnv('VITE_LOCAL_DOCS', '1');
    vi.stubEnv('VITE_LOCAL_DOCS_ORIGIN', origin);

    const digest = createHash('sha256').update(MANIFEST).digest('hex');
    const result = await fetchVerifiedDocument(entry(digest));

    expect(result.sha256).toBe(digest);
    expect(result.document.metadata.repository).toBe('example');
  });

  it('still rejects a loopback manifest with the wrong digest', async () => {
    vi.stubEnv('VITE_LOCAL_DOCS', '1');
    vi.stubEnv('VITE_LOCAL_DOCS_ORIGIN', origin);

    await expect(fetchVerifiedDocument(entry('b'.repeat(64)))).rejects.toMatchObject({
      failure: 'hash_mismatch',
    });
  });
});
