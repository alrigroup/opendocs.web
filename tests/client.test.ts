/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchDocument, IntegrityError } from '../src/services/opendocsClient';
import { sha256Hex } from '../src/utils/crypto';
import type { IndexRepository } from '../src/types/arod';

const DOCUMENT_BODY = JSON.stringify({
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
  chapters: [
    {
      id: 'chapter',
      order: 1,
      title: 'Chapter',
      sections: [{ id: 'section', order: 1, title: 'Section', blocks: [{ type: 'paragraph', text: 'Hi.' }] }],
    },
  ],
});

const ENDPOINT = '/arapi/opendocs/docs/alri-development/example';

function entry(sha256: string, docEndpoint = ENDPOINT): IndexRepository {
  return {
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
    doc_endpoint: docEndpoint,
    sha256,
    ref: 'a'.repeat(40),
    updated_at: '2026-12-10T12:00:00.000Z',
    lead: 'alexsanderalri',
    ownership_sha256: 'c'.repeat(64),
    docs_updated_at: '2026-12-10T11:00:00.000Z',
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchDocument', () => {
  it('requests the same-origin worker endpoint and verifies the digest', async () => {
    const digest = await sha256Hex(new TextEncoder().encode(DOCUMENT_BODY));
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(DOCUMENT_BODY, {
        status: 200,
        headers: { 'content-type': 'application/json', 'content-length': String(DOCUMENT_BODY.length) },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const result = await fetchDocument(entry(digest));

    expect(result.sha256).toBe(digest);
    expect(result.document.metadata.repository).toBe('example');
    expect(new TextDecoder().decode(result.raw)).toBe(DOCUMENT_BODY);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url] = fetchMock.mock.calls[0] as [string];
    expect(url).toBe(ENDPOINT);
    expect(url).not.toContain('raw.githubusercontent.com');
    expect(url).not.toContain('github.com');
  });

  it('keeps the verified bytes untouched, including a BOM, for the ARoD export', async () => {
    const body = `\uFEFF${DOCUMENT_BODY}`;
    const digest = await sha256Hex(new TextEncoder().encode(body));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 200 })));

    const result = await fetchDocument(entry(digest));

    expect(result.document.metadata.repository).toBe('example');
    expect(Array.from(result.raw.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode(result.raw)).toBe(body);
  });

  it('fails closed with a readable failure when Web Crypto is unavailable', async () => {
    const digest = await sha256Hex(new TextEncoder().encode(DOCUMENT_BODY));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(DOCUMENT_BODY, { status: 200 })));
    vi.stubGlobal('crypto', {});

    await expect(fetchDocument(entry(digest))).rejects.toMatchObject({
      name: 'IntegrityError',
      failure: 'crypto_unavailable',
    });
  });

  it('rejects a hash mismatch without parsing the payload', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(DOCUMENT_BODY, { status: 200 })));

    await expect(fetchDocument(entry('b'.repeat(64)))).rejects.toMatchObject({
      failure: 'hash_mismatch',
    });
  });

  it('blocks unsafe endpoints before any network call', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    for (const unsafe of [
      'https://raw.githubusercontent.com/alrigroup/example/main/alri-opendocs.arod',
      '//evil.example.com/arapi/opendocs/docs/alri-development/example',
      '/arapi/opendocs/docs/alri-development/../../etc/passwd',
      '/arapi/opendocs/docs/alri-development/example?x=1',
    ]) {
      await expect(fetchDocument(entry('a'.repeat(64), unsafe))).rejects.toMatchObject({
        failure: 'unsafe_url',
      });
    }

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('maps a 404 to not_found', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 404 })));

    await expect(fetchDocument(entry('a'.repeat(64)))).rejects.toMatchObject({ failure: 'not_found' });
  });

  it('rejects a document that is not valid JSON after a valid hash', async () => {
    const body = '{ definitely not json';
    const digest = await sha256Hex(new TextEncoder().encode(body));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 200 })));

    await expect(fetchDocument(entry(digest))).rejects.toMatchObject({ failure: 'invalid_json' });
  });

  it('rejects oversized documents declared by content-length', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('{}', { status: 200, headers: { 'content-length': String(6 * 1024 * 1024) } }),
      ),
    );

    await expect(fetchDocument(entry('a'.repeat(64)))).rejects.toMatchObject({ failure: 'too_large' });
  });

  it('rejects an index entry without a valid digest', async () => {
    await expect(fetchDocument(entry('not-a-digest'))).rejects.toBeInstanceOf(IntegrityError);
  });
});

describe('delivery invariants', () => {
  const client = readFileSync(resolve(import.meta.dirname, '../src/services/opendocsClient.ts'), 'utf8');

  it('never builds a GitHub raw URL in the browser client', () => {
    expect(client).not.toContain('raw.githubusercontent.com');
    expect(client).not.toContain('api.github.com');
  });

  it('targets only the internal documentation API', () => {
    expect(client).toContain("'/arapi/opendocs/index.json'");
    expect(client).toContain('/arapi/opendocs/docs/');
  });
});
