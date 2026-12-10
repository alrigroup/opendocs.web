/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import type { ArodDocument, ArodSource, Block, Chapter, Section } from '../types/arod';

export class ArodParseError extends Error {
  constructor(
    public readonly kind: 'invalid_json' | 'invalid_schema',
    message: string,
  ) {
    super(message);
    this.name = 'ArodParseError';
  }
}

const KNOWN_BLOCKS = new Set([
  'heading',
  'paragraph',
  'code',
  'callout',
  'table',
  'list',
  'api_endpoint',
  'source_ref',
  'image',
  'divider',
]);

const MAX_CHAPTERS = 200;
const MAX_SECTIONS = 500;
const MAX_BLOCKS = 2000;

/**
 * Browser-side structural validation.
 * Unknown block types are dropped (forward compatibility); broken structures fail closed.
 */
export const AROD_SCHEMA_VERSION = '1.1.0';

export function parseArodDocument(raw: string): ArodDocument {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new ArodParseError('invalid_json', 'Manifest is not valid JSON.');
  }

  if (!isRecord(value)) throw new ArodParseError('invalid_schema', 'Manifest must be an object.');
  if (value.schema_version !== AROD_SCHEMA_VERSION) {
    throw new ArodParseError('invalid_schema', `Unsupported schema_version: ${String(value.schema_version)}`);
  }

  const metadata = parseMetadata(value.metadata);
  const executiveSummary = requireString(value.executive_summary, 'executive_summary');
  const chapters = parseChapters(value.chapters);
  const source = parseSource(value.source);

  return {
    schema_version: AROD_SCHEMA_VERSION,
    metadata,
    executive_summary: executiveSummary,
    chapters,
    ...(source ? { source } : {}),
  };
}

/** Provenance is optional and advisory; malformed values are dropped, never trusted. */
function parseSource(value: unknown): ArodSource | undefined {
  if (!isRecord(value)) return undefined;

  const source: ArodSource = {};
  if (typeof value.docs_ref === 'string' && /^[a-f0-9]{40}$/.test(value.docs_ref)) {
    source.docs_ref = value.docs_ref;
  }
  if (typeof value.docs_updated_at === 'string' && !Number.isNaN(Date.parse(value.docs_updated_at))) {
    source.docs_updated_at = value.docs_updated_at;
  }
  if (isRecord(value.ownership)) {
    const path = typeof value.ownership.path === 'string' ? value.ownership.path : '';
    const sha256 = typeof value.ownership.sha256 === 'string' ? value.ownership.sha256 : '';
    if (/^[A-Za-z0-9._-]{1,120}$/.test(path) && /^[a-f0-9]{64}$/.test(sha256)) {
      source.ownership = { path, sha256 };
    }
  }

  return Object.keys(source).length > 0 ? source : undefined;
}

function parseMetadata(value: unknown): ArodDocument['metadata'] {
  if (!isRecord(value)) throw new ArodParseError('invalid_schema', 'metadata must be an object.');
  return {
    repository: requireString(value.repository, 'metadata.repository'),
    title: requireString(value.title, 'metadata.title'),
    division: requireString(value.division, 'metadata.division'),
    team: requireString(value.team, 'metadata.team'),
    version: requireString(value.version, 'metadata.version'),
    license: requireString(value.license, 'metadata.license'),
    status: requireString(value.status, 'metadata.status'),
    updated_at: requireString(value.updated_at, 'metadata.updated_at'),
    tags: Array.isArray(value.tags) ? value.tags.filter((tag): tag is string => typeof tag === 'string').slice(0, 20) : [],
    ...(typeof value.description === 'string' ? { description: value.description } : {}),
    ...(typeof value.lead === 'string' && /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(value.lead)
      ? { lead: value.lead }
      : {}),
  };
}

function parseChapters(value: unknown): Chapter[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ArodParseError('invalid_schema', 'chapters must be a non-empty array.');
  }

  return value.slice(0, MAX_CHAPTERS).map((chapter, index) => {
    if (!isRecord(chapter)) throw new ArodParseError('invalid_schema', `chapters[${index}] must be an object.`);
    return {
      id: requireString(chapter.id, `chapters[${index}].id`),
      order: requireNumber(chapter.order, `chapters[${index}].order`),
      title: requireString(chapter.title, `chapters[${index}].title`),
      ...(typeof chapter.category === 'string' ? { category: chapter.category } : {}),
      sections: parseSections(chapter.sections, index),
    };
  });
}

function parseSections(value: unknown, chapterIndex: number): Section[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ArodParseError('invalid_schema', `chapters[${chapterIndex}].sections must be a non-empty array.`);
  }

  return value.slice(0, MAX_SECTIONS).map((section, index) => {
    if (!isRecord(section)) {
      throw new ArodParseError('invalid_schema', `chapters[${chapterIndex}].sections[${index}] must be an object.`);
    }
    return {
      id: requireString(section.id, `sections[${index}].id`),
      order: requireNumber(section.order, `sections[${index}].order`),
      title: requireString(section.title, `sections[${index}].title`),
      blocks: parseBlocks(section.blocks),
    };
  });
}

function parseBlocks(value: unknown): Block[] {
  if (!Array.isArray(value)) return [];

  const blocks: Block[] = [];
  for (const candidate of value.slice(0, MAX_BLOCKS)) {
    const block = parseBlock(candidate);
    if (block) blocks.push(block);
  }
  return blocks;
}

function parseBlock(value: unknown): Block | null {
  if (!isRecord(value) || typeof value.type !== 'string') return null;
  if (!KNOWN_BLOCKS.has(value.type)) return null;

  switch (value.type) {
    case 'heading':
      return {
        type: 'heading',
        level: clamp(requireNumber(value.level, 'heading.level'), 1, 6),
        text: requireString(value.text, 'heading.text'),
      };
    case 'paragraph':
      return { type: 'paragraph', text: requireString(value.text, 'paragraph.text') };
    case 'code':
      return {
        type: 'code',
        language: typeof value.language === 'string' ? value.language : '',
        ...(typeof value.filename === 'string' ? { filename: value.filename } : {}),
        code: typeof value.code === 'string' ? value.code : '',
      };
    case 'callout':
      return {
        type: 'callout',
        variant: isCalloutVariant(value.variant) ? value.variant : 'note',
        ...(typeof value.title === 'string' ? { title: value.title } : {}),
        text: requireString(value.text, 'callout.text'),
      };
    case 'table':
      return {
        type: 'table',
        headers: stringArray(value.headers),
        rows: Array.isArray(value.rows) ? value.rows.map(stringArray).filter((row) => row.length > 0) : [],
      };
    case 'list':
      return {
        type: 'list',
        ordered: value.ordered === true,
        items: stringArray(value.items),
      };
    case 'api_endpoint':
      return {
        type: 'api_endpoint',
        method: typeof value.method === 'string' ? value.method.toUpperCase() : 'GET',
        path: typeof value.path === 'string' ? value.path : '/',
        ...(typeof value.description === 'string' ? { description: value.description } : {}),
      };
    case 'source_ref':
      return {
        type: 'source_ref',
        label: requireString(value.label, 'source_ref.label'),
        file: requireString(value.file, 'source_ref.file'),
        ...(typeof value.line_start === 'number' ? { line_start: value.line_start } : {}),
        ...(typeof value.line_end === 'number' ? { line_end: value.line_end } : {}),
        github_url: requireString(value.github_url, 'source_ref.github_url'),
      };
    case 'image':
      return {
        type: 'image',
        src: requireString(value.src, 'image.src'),
        alt: typeof value.alt === 'string' ? value.alt : '',
        ...(typeof value.caption === 'string' ? { caption: value.caption } : {}),
      };
    case 'divider':
      return { type: 'divider' };
    default:
      return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requireString(value: unknown, path: string): string {
  if (typeof value !== 'string') {
    throw new ArodParseError('invalid_schema', `${path} must be a string.`);
  }
  return value;
}

function requireNumber(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ArodParseError('invalid_schema', `${path} must be a number.`);
  }
  return value;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.trunc(value)));
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

/**
 * Section titles in the corpus sometimes bake their own number ("1. Scope", "2.1 Scope").
 * Removing it keeps the reader and the exports on a single computed hierarchy.
 */
export function stripHeadingNumber(title: string): string {
  const stripped = title.replace(/^\d+(?:\.\d+)*[.)]?\s+/, '').trim();
  return stripped || title;
}

function isCalloutVariant(value: unknown): value is 'note' | 'tip' | 'warning' | 'caution' {
  return value === 'note' || value === 'tip' || value === 'warning' || value === 'caution';
}
