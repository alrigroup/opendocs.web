/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchVerifiedDocument, IntegrityError } from '../src/services/opendocsClient';
import { sha256Hex } from '../src/utils/crypto';
import type { IndexRepository } from '../src/types/arod';

const MANIFEST_BODY = JSON.stringify({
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
      sections: [{ id: 'section', order: 1, title: 'Section', blocks: [{ type: 'paragraph', text: 'Hi.' }] }],
    },
  ],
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
    arod_raw_url: 'https://raw.githubusercontent.com/alrigroup/example/deadbeef/alri-opendocs.arod',
    sha256,
    ref: 'deadbeef',
    updated_at: '2026-12-10T12:00:00.000Z',
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchVerifiedDocument', () => {
  it('verifies the digest before parsing and returns the document', async () => {
    const digest = await sha256Hex(new TextEncoder().encode(MANIFEST_BODY));
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(MANIFEST_BODY, {
          status: 200,
          headers: { 'content-type': 'application/json', 'content-length': String(MANIFEST_BODY.length) },
        }),
      ),
    );

    const result = await fetchVerifiedDocument(entry(digest));
    expect(result.sha256).toBe(digest);
    expect(result.document.metadata.repository).toBe('example');
  });

  it('rejects a hash mismatch without parsing the payload', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(MANIFEST_BODY, { status: 200 })),
    );

    await expect(fetchVerifiedDocument(entry('b'.repeat(64)))).rejects.toMatchObject({
      failure: 'hash_mismatch',
    });
  });

  it('blocks manifests served from outside the allowlisted host', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const unsafe = { ...entry('a'.repeat(64)), arod_raw_url: 'https://evil.example.com/x.arod' };
    await expect(fetchVerifiedDocument(unsafe)).rejects.toBeInstanceOf(IntegrityError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a manifest that is not valid JSON after a valid hash', async () => {
    const body = '{ definitely not json';
    const digest = await sha256Hex(new TextEncoder().encode(body));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 200 })));

    await expect(fetchVerifiedDocument(entry(digest))).rejects.toMatchObject({ failure: 'invalid_json' });
  });

  it('rejects oversized manifests declared by content-length', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response('{}', { status: 200, headers: { 'content-length': String(6 * 1024 * 1024) } }),
      ),
    );

    await expect(fetchVerifiedDocument(entry('a'.repeat(64)))).rejects.toMatchObject({ failure: 'too_large' });
  });
});
