/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { describe, expect, it } from 'vitest';
import {
  convertDocument,
  createExportFile,
  exportFilename,
  formatBytes,
} from '../src/export/documentExport';
import type { ArodDocument, IndexRepository } from '../src/types/arod';

const SHA256 = 'a'.repeat(64);

const DOCUMENT: ArodDocument = {
  schema_version: '1.1.0',
  metadata: {
    repository: 'example',
    title: 'Example Manual',
    division: 'ALRI Development',
    team: 'Core Infrastructure',
    version: '1.2.3',
    license: 'ARGLP',
    status: 'stable',
    updated_at: '2026-12-10T12:00:00.000Z',
    tags: ['example'],
    description: 'A manual used by the export tests.',
    lead: 'alexsanderalri',
  },
  executive_summary: 'Summary of the example manual.',
  chapters: [
    {
      id: 'chapter-one',
      order: 1,
      title: 'Chapter One',
      category: 'Architecture',
      sections: [
        {
          id: 'section-one',
          order: 1,
          title: '1. Section One',
          blocks: [
            { type: 'heading', level: 1, text: 'Nested heading' },
            { type: 'paragraph', text: 'First paragraph.' },
            {
              type: 'code',
              language: 'ts',
              filename: 'src/example.ts',
              code: 'const fence = "```";\nexport default fence;',
            },
            { type: 'callout', variant: 'warning', title: 'Careful', text: 'Do not skip this.' },
            {
              type: 'table',
              headers: ['Name', 'Value'],
              rows: [
                ['alpha', '1'],
                ['pipe|inside', '2'],
              ],
            },
            { type: 'list', ordered: true, items: ['First item', 'Second item'] },
            { type: 'api_endpoint', method: 'get', path: '/v1/things', description: 'Lists things.' },
            {
              type: 'source_ref',
              label: 'server.ts',
              file: 'src/server.ts',
              line_start: 10,
              line_end: 20,
              github_url: 'https://github.com/alrigroup/example/blob/main/src/server.ts#L10-L20',
            },
            {
              type: 'image',
              src: 'https://cdn.alrigroup.com/example.png',
              alt: 'Example diagram',
              caption: 'Figure one.',
            },
            { type: 'divider' },
          ],
        },
      ],
    },
  ],
};

const ENTRY: IndexRepository = {
  name: 'example',
  full_name: 'alrigroup/example',
  title: 'Example Manual',
  division: 'ALRI Development',
  division_id: 'alri-development',
  team: 'Core Infrastructure',
  version: '1.2.3',
  license: 'ARGLP',
  status: 'stable',
  github_url: 'https://github.com/alrigroup/example',
  doc_endpoint: '/arapi/opendocs/docs/alri-development/example',
  sha256: SHA256,
  ref: 'b'.repeat(40),
  updated_at: '2026-12-10T12:00:00.000Z',
  lead: 'alexsanderalri',
  ownership_sha256: null,
  docs_updated_at: '2026-12-10T11:00:00.000Z',
};

const context = () => ({ document: DOCUMENT, entry: ENTRY, sha256: SHA256 });

describe('markdown export', () => {
  it('writes front matter with the verified digest', async () => {
    const output = await convertDocument('markdown', context());

    expect(output.startsWith('---\n')).toBe(true);
    expect(output).toContain('title: "Example Manual"');
    expect(output).toContain(`digest: "sha256:${SHA256}"`);
    expect(output).toContain('generator: "OpenDocs (opendocs.web)"');
    expect(output).toContain('# Example Manual');
    expect(output).toContain('## Executive summary');
    expect(output).toContain('## 1. Chapter One');
    expect(output).toContain('### 1.1 Section One');
    expect(output).not.toContain('1.1 1.');
  });

  it('renders every block type without raw HTML', async () => {
    const output = await convertDocument('markdown', context());

    expect(output).toContain('#### Nested heading');
    expect(output).toContain('**`src/example.ts`**');
    expect(output).toContain('````ts');
    expect(output).toContain('> [!WARNING]');
    expect(output).toContain('> **Careful**');
    expect(output).toContain('| Name | Value |');
    expect(output).toContain('| pipe\\|inside | 2 |');
    expect(output).toContain('1. First item');
    expect(output).toContain('**`GET /v1/things`**');
    expect(output).toContain('[server.ts](https://github.com/alrigroup/example/blob/main/src/server.ts#L10-L20)');
    expect(output).toContain('![Example diagram](https://cdn.alrigroup.com/example.png)');
    expect(output).toContain('*Figure one.*');
    expect(output).toContain('\n---\n');
    expect(output).not.toContain('<div');
  });

  it('keeps the code fence longer than any backtick run inside', async () => {
    const output = await convertDocument('markdown', context());
    expect(output).toContain('````ts\nconst fence = "```";');
  });
});

describe('plain text export', () => {
  it('uses readable headings and underline rules', async () => {
    const output = await convertDocument('plaintext', context());

    expect(output.startsWith('EXAMPLE MANUAL\n==============')).toBe(true);
    expect(output).toContain('EXECUTIVE SUMMARY');
    expect(output).toContain('CHAPTER 1. CHAPTER ONE');
    expect(output).toContain('1.1 Section One');
    expect(output).toContain('[WARNING] Careful');
    expect(output).toContain('* * *');
    expect(output).toContain('GET /v1/things');
  });

  it('wraps paragraphs to the configured width', async () => {
    const output = await convertDocument('plaintext', context());
    const paragraph = output
      .split('\n')
      .filter((line) => line.includes('Summary of the example manual.'));
    expect(paragraph).toHaveLength(1);
    expect(paragraph[0].length).toBeLessThanOrEqual(96);
  });
});

describe('file assembly', () => {
  it('returns a markdown file with a safe name', async () => {
    const file = await createExportFile('markdown', context());

    expect(file.filename).toBe(`example-v1.2.3-${'a'.repeat(8)}.md`);
    expect(file.size).toBeGreaterThan(0);
    expect(file.blob.type).toContain('text/markdown');
  });

  it('returns the ARoD bytes untouched, BOM included', async () => {
    const raw = new Uint8Array([0xef, 0xbb, 0xbf, 0x7b, 0x7d]);
    const file = await createExportFile('arod', context(), { raw });
    const bytes = new Uint8Array(await file.blob.arrayBuffer());

    expect(file.filename.endsWith('.arod')).toBe(true);
    expect(Array.from(bytes)).toEqual(Array.from(raw));
  });

  it('refuses to fake an ARoD file when the bytes are missing', async () => {
    await expect(createExportFile('arod', context())).rejects.toThrow(/bytes are not available/);
  });

  it('reports progress up to 1', async () => {
    const ratios: number[] = [];
    await convertDocument('markdown', context(), { onProgress: (ratio) => ratios.push(ratio) });

    expect(ratios.length).toBeGreaterThan(0);
    expect(ratios.at(-1)).toBe(1);
  });

  it('honours an aborted signal', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(
      convertDocument('markdown', context(), { signal: controller.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('helpers', () => {
  it('sanitises the file name', () => {
    const entry = { ...ENTRY, name: 'Weird Name/../x', version: '1.0.0+build/7' };
    expect(exportFilename(entry, SHA256, 'txt')).toBe('weird-name-..-x-v1.0.0-build-7-aaaaaaaa.txt');
  });

  it('formats byte sizes', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB');
  });
});
