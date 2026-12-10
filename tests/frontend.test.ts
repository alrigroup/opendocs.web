/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { describe, expect, it } from 'vitest';
import { constantTimeHexEqual, isSha256Hex, sha256Hex } from '../src/utils/crypto';
import { clampText, isManifestUrl, isSafeImage, isSafeLink, shortHash } from '../src/utils/sanitize';
import { parseArodDocument, ArodParseError } from '../src/utils/arod';
import { normalizeIndex } from '../src/services/opendocsClient';

const ABC_DIGEST = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

function minimalDocument(): Record<string, unknown> {
  return {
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
      tags: ['example'],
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
  };
}

const MANIFEST = 'https://raw.githubusercontent.com/alrigroup/example/deadbeef/alri-opendocs.arod';
const HASH = 'a'.repeat(64);

describe('sha256', () => {
  it('matches the known digest for "abc"', async () => {
    const bytes = new TextEncoder().encode('abc');
    expect(await sha256Hex(bytes)).toBe(ABC_DIGEST);
    expect(isSha256Hex(ABC_DIGEST)).toBe(true);
  });

  it('compares digests without accepting malformed input', () => {
    expect(constantTimeHexEqual(HASH, HASH)).toBe(true);
    expect(constantTimeHexEqual(HASH, 'b'.repeat(64))).toBe(false);
    expect(constantTimeHexEqual(HASH, 'A'.repeat(64))).toBe(false);
    expect(constantTimeHexEqual(HASH, 'abc')).toBe(false);
  });
});

describe('url allowlists', () => {
  it('only accepts https manifest URLs on raw.githubusercontent.com', () => {
    expect(isManifestUrl(MANIFEST)).toBe(true);
    expect(isManifestUrl('http://raw.githubusercontent.com/x/y/main/a.arod')).toBe(false);
    expect(isManifestUrl('https://evil.example.com/x.arod')).toBe(false);
    expect(isManifestUrl('https://raw.githubusercontent.com.evil.com/x.arod')).toBe(false);
  });

  it('restricts image hosts and extensions', () => {
    expect(isSafeImage('https://cdn.alrigroup.com/logo.png')).toBe(true);
    expect(isSafeImage('https://raw.githubusercontent.com/a/b/main/x.webp')).toBe(true);
    expect(isSafeImage('https://evil.example.com/x.png')).toBe(false);
    expect(isSafeImage('https://cdn.alrigroup.com/logo.exe')).toBe(false);
  });

  it('restricts outbound links to trusted hosts', () => {
    expect(isSafeLink('https://github.com/alrigroup')).toBe(true);
    expect(isSafeLink('javascript:alert(1)')).toBe(false);
    expect(isSafeLink('https://evil.example.com')).toBe(false);
  });

  it('clamps and shortens untrusted strings', () => {
    expect(clampText('abcdef', 4)).toBe('abc…');
    expect(shortHash(HASH, 4, 4)).toBe('aaaa…aaaa');
  });
});

describe('manifest parsing', () => {
  it('accepts a structurally valid manifest', () => {
    const parsed = parseArodDocument(JSON.stringify(minimalDocument()));
    expect(parsed.metadata.repository).toBe('example');
    expect(parsed.chapters[0].sections[0].blocks).toHaveLength(1);
  });

  it('drops unknown block types instead of rendering them', () => {
    const document = minimalDocument() as { chapters: Array<{ sections: Array<{ blocks: unknown[] }> }> };
    document.chapters[0].sections[0].blocks = [
      { type: 'iframe', src: 'https://evil.example.com' },
      { type: 'paragraph', text: 'safe' },
    ];
    const parsed = parseArodDocument(JSON.stringify(document));
    expect(parsed.chapters[0].sections[0].blocks).toEqual([{ type: 'paragraph', text: 'safe' }]);
  });

  it('fails closed on a broken structure', () => {
    expect(() => parseArodDocument('{not json')).toThrowError(ArodParseError);
    expect(() => parseArodDocument(JSON.stringify({ schema_version: '2.0.0' }))).toThrowError(ArodParseError);
  });
});

describe('index normalization', () => {
  it('drops entries with unsafe or mismatched data', () => {
    const payload = normalizeIndex({
      schema_version: '1.0.0',
      generated_at: '2026-12-10T12:00:00.000Z',
      sync_interval_seconds: 30,
      divisions: [
        {
          id: 'alri-development',
          name: 'ALRI Development',
          repositories: [
            {
              name: 'good',
              full_name: 'alrigroup/good',
              github_url: 'https://github.com/alrigroup/good',
              arod_raw_url: MANIFEST,
              sha256: HASH,
              default_branch: 'main',
            },
            {
              name: 'http',
              full_name: 'alrigroup/http',
              github_url: 'https://github.com/alrigroup/http',
              arod_raw_url: 'http://raw.githubusercontent.com/alrigroup/http/main/x.arod',
              sha256: HASH,
              default_branch: 'main',
            },
            {
              name: 'badhash',
              full_name: 'alrigroup/badhash',
              github_url: 'https://github.com/alrigroup/badhash',
              arod_raw_url: MANIFEST,
              sha256: 'not-a-hash',
              default_branch: 'main',
            },
          ],
        },
      ],
    });

    expect(payload.divisions).toHaveLength(1);
    expect(payload.divisions[0].repositories.map((entry) => entry.name)).toEqual(['good']);
  });
});
