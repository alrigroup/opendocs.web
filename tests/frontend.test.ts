/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { describe, expect, it } from 'vitest';
import { constantTimeHexEqual, isSha256Hex, sha256Hex } from '../src/utils/crypto';
import { clampText, isSafeImage, isSafeLink, shortHash } from '../src/utils/sanitize';
import { parseArodDocument, ArodParseError } from '../src/utils/arod';
import { normalizeIndex } from '../src/services/opendocsClient';
import { parseRoute, repositoryHref } from '../src/hooks/useHashRoute';

const ABC_DIGEST = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';

function minimalDocument(): Record<string, unknown> {
  return {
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
      tags: ['example'],
      lead: 'alexsanderalri',
    },
    executive_summary: 'Summary.',
    source: {
      docs_ref: 'b'.repeat(40),
      docs_updated_at: '2026-12-10T11:00:00.000Z',
      ownership: { path: 'alri-responsibility.arord', sha256: 'c'.repeat(64) },
    },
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

const HASH = 'a'.repeat(64);
const ENDPOINT = '/arapi/opendocs/docs/alri-development/good';

function repository(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: 'good',
    full_name: 'alrigroup/good',
    title: 'Good Project',
    division: 'ALRI Development',
    division_id: 'alri-development',
    team: 'Core',
    version: '1.0.0',
    license: 'ARGLP',
    status: 'stable',
    github_url: 'https://github.com/alrigroup/good',
    doc_endpoint: ENDPOINT,
    sha256: HASH,
    ref: 'a'.repeat(40),
    updated_at: '2026-12-10T12:00:00.000Z',
    lead: 'alexsanderalri',
    ownership_sha256: 'c'.repeat(64),
    docs_updated_at: '2026-12-10T11:00:00.000Z',
    ...overrides,
  };
}

function indexWith(repositories: Array<Record<string, unknown>>): unknown {
  return {
    schema_version: '1.0.0',
    generated_at: '2026-12-10T12:00:00.000Z',
    sync_interval_seconds: 60,
    divisions: [{ id: 'alri-development', name: 'ALRI Development', repositories }],
  };
}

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
  it('restricts image hosts and extensions', () => {
    expect(isSafeImage('https://cdn.alrigroup.com/logo.png')).toBe(true);
    expect(isSafeImage('https://raw.githubusercontent.com/a/b/main/x.webp')).toBe(true);
    expect(isSafeImage('https://evil.example.com/x.png')).toBe(false);
    expect(isSafeImage('https://cdn.alrigroup.com/logo.exe')).toBe(false);
    expect(isSafeImage('http://cdn.alrigroup.com/logo.png')).toBe(false);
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

  it('keeps the lead and the bound ownership record', () => {
    const parsed = parseArodDocument(JSON.stringify(minimalDocument()));
    expect(parsed.metadata.lead).toBe('alexsanderalri');
    expect(parsed.source).toEqual({
      docs_ref: 'b'.repeat(40),
      docs_updated_at: '2026-12-10T11:00:00.000Z',
      ownership: { path: 'alri-responsibility.arord', sha256: 'c'.repeat(64) },
    });
  });

  it('drops malformed provenance instead of trusting it', () => {
    const document = minimalDocument() as { source: Record<string, unknown> };
    document.source = {
      docs_ref: 'not-a-sha',
      docs_updated_at: 'yesterday',
      ownership: { path: '../../etc/passwd', sha256: 'nope' },
    };
    const parsed = parseArodDocument(JSON.stringify(document));
    expect(parsed.source).toBeUndefined();
  });

  it('rejects the old 1.0.0 manifest', () => {
    const document = minimalDocument();
    document.schema_version = '1.0.0';
    expect(() => parseArodDocument(JSON.stringify(document))).toThrowError(/Unsupported schema_version/);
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
  it('keeps a valid entry', () => {
    const payload = normalizeIndex(indexWith([repository()]));
    expect(payload.divisions[0].repositories[0]).toMatchObject({
      name: 'good',
      title: 'Good Project',
      doc_endpoint: ENDPOINT,
      lead: 'alexsanderalri',
      ownership_sha256: 'c'.repeat(64),
      docs_updated_at: '2026-12-10T11:00:00.000Z',
    });
  });

  it('drops entries with unsafe endpoints, hashes or mismatched slugs', () => {
    const payload = normalizeIndex(
      indexWith([
        repository(),
        repository({ name: 'absolute', doc_endpoint: 'https://evil.example.com/x' }),
        repository({ name: 'mismatch', doc_endpoint: '/arapi/opendocs/docs/alri-development/other' }),
        repository({ name: 'badhash', sha256: 'not-a-hash' }),
        repository({ name: 'traversal', doc_endpoint: '/arapi/opendocs/docs/alri-development/..%2F..%2Fetc' }),
        repository({ name: 'nocrypto', sha256: undefined }),
        repository({ name: 'badrepo', github_url: 'http://github.com/alrigroup/badrepo' }),
      ]),
    );

    expect(payload.divisions[0].repositories.map((entry) => entry.name)).toEqual(['good']);
  });

  it('rejects an index with an unsupported schema version', () => {
    expect(() => normalizeIndex({ schema_version: '2.0.0', divisions: [] })).toThrow();
  });
});

describe('hash routes', () => {
  it('keeps a section anchor inside the document route', () => {
    expect(parseRoute('#/docs/alri-development/opendocs.web/section-overview')).toEqual({
      kind: 'repository',
      divisionId: 'alri-development',
      repositoryName: 'opendocs.web',
      anchor: 'section-overview',
    });
  });

  it('builds a route-safe anchor instead of replacing the route', () => {
    expect(repositoryHref('alri-development', 'opendocs.web', 'credits')).toBe(
      '#/docs/alri-development/opendocs.web/credits',
    );
    expect(parseRoute(repositoryHref('alri-development', 'opendocs.web'))).toEqual({
      kind: 'repository',
      divisionId: 'alri-development',
      repositoryName: 'opendocs.web',
    });
  });

  it('still falls back to home for an unknown hash', () => {
    expect(parseRoute('#chapter-overview')).toEqual({ kind: 'home' });
  });
});
