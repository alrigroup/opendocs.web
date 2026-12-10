/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import type { ArodDocument, Block, CalloutVariant, IndexRepository } from '../types/arod';
import { stripHeadingNumber } from '../utils/arod';

export type TextExportFormat = 'markdown' | 'plaintext';
export type ExportFormat = TextExportFormat | 'arod';

export interface ExportContext {
  document: ArodDocument;
  entry: IndexRepository;
  sha256: string;
}

export interface ExportProgressOptions {
  /** Receives a ratio between 0 and 1. */
  onProgress?: (ratio: number) => void;
  signal?: AbortSignal;
  /** Yield to the event loop after this many blocks even when the budget was not spent. */
  yieldEvery?: number;
}

export interface ExportFile {
  blob: Blob;
  filename: string;
  size: number;
}

const CALLOUT_LABELS: Record<CalloutVariant, string> = {
  note: 'NOTE',
  tip: 'TIP',
  warning: 'WARNING',
  caution: 'CAUTION',
};

const WRAP_WIDTH = 96;

/**
 * Converts a verified ARoD document to Markdown or plain text. The work is sliced so a large
 * manual never blocks a frame: every few blocks the function yields to the event loop.
 */
export async function convertDocument(
  format: TextExportFormat,
  context: ExportContext,
  options: ExportProgressOptions = {},
): Promise<string> {
  const render = format === 'markdown' ? renderMarkdown : renderPlainText;
  const tasks = collectTasks(context, render);
  const output: string[] = [];
  const yieldEvery = options.yieldEvery ?? 32;
  let lastYield = performance.now();

  for (let index = 0; index < tasks.length; index += 1) {
    if (options.signal?.aborted) {
      throw new DOMException('The export was cancelled.', 'AbortError');
    }

    output.push(tasks[index]());
    const spent = performance.now() - lastYield;
    const due = spent >= 8 || (index + 1) % yieldEvery === 0;

    if (due && index < tasks.length - 1) {
      options.onProgress?.((index + 1) / tasks.length);
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0);
      });
      lastYield = performance.now();
    }
  }

  options.onProgress?.(1);
  return `${output.filter((part) => part.length > 0).join('\n\n')}\n`;
}

/** Builds the downloadable file for a text format or for the original manifest bytes. */
export async function createExportFile(
  format: ExportFormat,
  context: ExportContext,
  options: ExportProgressOptions & { raw?: Uint8Array } = {},
): Promise<ExportFile> {
  if (format === 'arod') {
    if (!options.raw) {
      throw new Error('The verified manifest bytes are not available for this document.');
    }
    const bytes = new Uint8Array(options.raw);
    const blob = new Blob([bytes], { type: 'application/json' });
    return { blob, filename: exportFilename(context.entry, context.sha256, 'arod'), size: blob.size };
  }

  const text = await convertDocument(format, context, options);
  const markdown = format === 'markdown';
  const blob = new Blob([text], {
    type: markdown ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8',
  });

  return {
    blob,
    filename: exportFilename(context.entry, context.sha256, markdown ? 'md' : 'txt'),
    size: blob.size,
  };
}

/** `<repo>-v<version>-<digest prefix>.<extension>`, safe for every filesystem. */
export function exportFilename(
  entry: IndexRepository,
  sha256: string,
  extension: string,
): string {
  const base = `${entry.name}-v${entry.version}-${sha256.slice(0, 8)}`
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');

  return `${base || 'document'}.${extension}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kilobytes = bytes / 1024;
  if (kilobytes < 1024) return `${kilobytes < 10 ? kilobytes.toFixed(1) : Math.round(kilobytes)} KB`;
  return `${(kilobytes / 1024).toFixed(1)} MB`;
}

/* ------------------------------------------------------------------ tasks */

type Renderer = (context: ExportContext) => {
  header: () => string;
  summary: () => string;
  chapter: (order: number, title: string) => string;
  section: (chapterOrder: number, order: number, title: string) => string;
  block: (block: Block) => string;
};

function collectTasks(context: ExportContext, render: Renderer): Array<() => string> {
  const parts = render(context);
  const tasks: Array<() => string> = [parts.header, parts.summary];

  for (const chapter of context.document.chapters) {
    tasks.push(() => parts.chapter(chapter.order, chapter.title));
    for (const section of chapter.sections) {
      tasks.push(() => parts.section(chapter.order, section.order, section.title));
      for (const block of section.blocks) {
        tasks.push(() => parts.block(block));
      }
    }
  }

  return tasks;
}

/* --------------------------------------------------------------- markdown */

function renderMarkdown(context: ExportContext): ReturnType<Renderer> {
  const { metadata } = context.document;

  return {
    header: () => {
      const lines = [
        '---',
        `title: ${yaml(metadata.title)}`,
        `repository: ${yaml(metadata.repository)}`,
        `division: ${yaml(metadata.division)}`,
        `team: ${yaml(metadata.team)}`,
        `lead: ${yaml(metadata.lead ?? context.entry.lead ?? 'not declared')}`,
        `version: ${yaml(metadata.version)}`,
        `license: ${yaml(metadata.license)}`,
        `status: ${yaml(metadata.status)}`,
        `updated: ${yaml(metadata.updated_at)}`,
        `source: ${yaml(context.entry.github_url)}`,
        `digest: ${yaml(`sha256:${context.sha256}`)}`,
        'generator: "OpenDocs (opendocs.web)"',
        '---',
        '',
        `# ${metadata.title}`,
        '',
        `**${metadata.division} · v${metadata.version} · ${metadata.license} · ${metadata.status}**`,
      ];

      if (metadata.description) lines.push('', metadata.description);
      if (metadata.lead) {
        lines.push('', `Lead: [@${metadata.lead}](https://github.com/${metadata.lead})`);
      }
      lines.push('', `Source: ${context.entry.github_url}`);

      return lines.join('\n');
    },

    summary: () =>
      context.document.executive_summary
        ? `## Executive summary\n\n${context.document.executive_summary}`
        : '',

    chapter: (order, title) => `## ${order}. ${title}`,

    section: (chapterOrder, order, title) => `### ${sectionLabel(chapterOrder, order, title)}`,

    block: renderMarkdownBlock,
  };
}

function renderMarkdownBlock(block: Block): string {
  switch (block.type) {
    case 'heading':
      return `${'#'.repeat(Math.min(6, Math.max(4, 3 + block.level)))} ${block.text}`;
    case 'paragraph':
      return block.text;
    case 'code': {
      const fence = codeFence(block.code);
      const label = block.filename ? `**\`${block.filename}\`**\n\n` : '';
      return `${label}${fence}${block.language}\n${block.code}\n${fence}`;
    }
    case 'callout': {
      const lines = [`> [!${CALLOUT_LABELS[block.variant]}]`];
      if (block.title) lines.push(`> **${block.title}**`, '>');
      lines.push(...block.text.split('\n').map((line) => `> ${line}`));
      return lines.join('\n');
    }
    case 'table': {
      const header = `| ${block.headers.map(tableCell).join(' | ')} |`;
      const divider = `| ${block.headers.map(() => '---').join(' | ')} |`;
      const rows = block.rows.map((row) => `| ${row.map(tableCell).join(' | ')} |`);
      return [header, divider, ...rows].join('\n');
    }
    case 'list':
      return block.items
        .map((item, index) => `${block.ordered ? `${index + 1}.` : '-'} ${item}`)
        .join('\n');
    case 'api_endpoint': {
      const head = `**\`${block.method.toUpperCase()} ${block.path}\`**`;
      return block.description ? `${head}\n\n${block.description}` : head;
    }
    case 'source_ref': {
      const range = block.line_start
        ? `:${block.line_start}${block.line_end ? `-${block.line_end}` : ''}`
        : '';
      return `\`${block.file}${range}\` — [${block.label}](${block.github_url})`;
    }
    case 'image': {
      const image = `![${block.alt}](${block.src})`;
      return block.caption ? `${image}\n\n*${block.caption}*` : image;
    }
    case 'divider':
      return '---';
    default:
      return '';
  }
}

/**
 * Documents in the wild sometimes bake their own number into the title. Prefixing both would
 * produce "1.2 1. Scope", so the baked number is removed and the order wins.
 */
function sectionLabel(chapterOrder: number, order: number, title: string): string {
  return `${chapterOrder}.${order} ${stripHeadingNumber(title)}`;
}

function codeFence(code: string): string {
  const longest = Math.max(0, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  return '`'.repeat(Math.max(3, longest + 1));
}

function tableCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n+/g, '<br>').trim();
}

function yaml(value: string): string {
  // A JSON string is also a valid YAML double-quoted scalar, so quotes and colons stay safe.
  return JSON.stringify(value);
}

/* -------------------------------------------------------------- plaintext */

function renderPlainText(context: ExportContext): ReturnType<Renderer> {
  const { metadata } = context.document;

  return {
    header: () => {
      const lines = [
        metadata.title.toUpperCase(),
        '='.repeat(Math.min(96, metadata.title.length)),
        '',
        `${metadata.division} · v${metadata.version} · ${metadata.license} · ${metadata.status}`,
      ];
      if (metadata.description) lines.push('', wrap(metadata.description));
      if (metadata.lead) lines.push('', `Lead: @${metadata.lead}`);
      lines.push(
        '',
        `Source: ${context.entry.github_url}`,
        `Digest: sha256:${context.sha256}`,
        'Generated by OpenDocs (opendocs.web)',
      );
      return lines.join('\n');
    },

    summary: () =>
      context.document.executive_summary
        ? `EXECUTIVE SUMMARY\n${'-'.repeat(17)}\n\n${wrap(context.document.executive_summary)}`
        : '',

    chapter: (order, title) => {
      const label = `CHAPTER ${order}. ${title.toUpperCase()}`;
      return `${label}\n${'='.repeat(Math.min(96, label.length))}`;
    },

    section: (chapterOrder, order, title) => {
      const label = sectionLabel(chapterOrder, order, title);
      return `${label}\n${'-'.repeat(Math.min(96, label.length))}`;
    },

    block: renderPlainTextBlock,
  };
}

function renderPlainTextBlock(block: Block): string {
  switch (block.type) {
    case 'heading': {
      const label = block.text.toUpperCase();
      return `${label}\n${'-'.repeat(Math.min(96, label.length))}`;
    }
    case 'paragraph':
      return wrap(block.text);
    case 'code': {
      const fence = codeFence(block.code);
      const label = block.filename ? `${block.filename}\n` : '';
      return `${label}${fence}${block.language}\n${block.code}\n${fence}`;
    }
    case 'callout': {
      const title = block.title ? ` ${block.title}` : '';
      const body = block.text
        .split('\n')
        .map((line) => wrap(line, WRAP_WIDTH - 2))
        .join('\n');
      return `[${CALLOUT_LABELS[block.variant]}]${title}\n${indent(body, '  ')}`;
    }
    case 'table':
      return renderTextTable(block.headers, block.rows);
    case 'list':
      return block.items
        .map((item, index) => {
          const marker = block.ordered ? `${index + 1}.` : '-';
          return wrap(item, WRAP_WIDTH, ' '.repeat(marker.length + 1), `${marker} `);
        })
        .join('\n');
    case 'api_endpoint': {
      const head = `${block.method.toUpperCase()} ${block.path}`;
      return block.description ? `${head}\n\n${wrap(block.description)}` : head;
    }
    case 'source_ref': {
      const range = block.line_start
        ? `:${block.line_start}${block.line_end ? `-${block.line_end}` : ''}`
        : '';
      return `${block.label} (${block.file}${range})\n  ${block.github_url}`;
    }
    case 'image': {
      const lines = [`[image: ${block.alt}]`, `  ${block.src}`];
      if (block.caption) lines.push(`  ${block.caption}`);
      return lines.join('\n');
    }
    case 'divider':
      return '* * *';
    default:
      return '';
  }
}

function renderTextTable(headers: string[], rows: string[][]): string {
  const widths = headers.map((header, column) =>
    Math.max(
      header.length,
      ...rows.map((row) => (row[column] ?? '').length),
    ),
  );

  const line = (cells: string[]): string =>
    `| ${cells.map((cell, column) => (cell ?? '').padEnd(widths[column])).join(' | ')} |`;
  const divider = `| ${widths.map((width) => '-'.repeat(width)).join(' | ')} |`;

  return [line(headers), divider, ...rows.map((row) => line(row))].join('\n');
}

function wrap(text: string, width = WRAP_WIDTH, indent = '', firstPrefix = ''): string {
  return text
    .split('\n')
    .map((paragraph) =>
      wrapLine(paragraph, width, indent, firstPrefix),
    )
    .join('\n');
}

function wrapLine(line: string, width: number, indent: string, firstPrefix: string): string {
  const words = line.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return indent;

  const lines: string[] = [];
  let current = firstPrefix || indent;

  for (const word of words) {
    const separator = current === firstPrefix || current.trim().length === 0 ? '' : ' ';
    if (current.length + separator.length + word.length > width && current.trim().length > 0) {
      lines.push(current);
      current = `${indent}${word}`;
    } else {
      current += `${separator}${word}`;
    }
  }

  lines.push(current);
  return lines.join('\n');
}

function indent(text: string, prefix: string): string {
  return text
    .split('\n')
    .map((line) => `${prefix}${line}`)
    .join('\n');
}
