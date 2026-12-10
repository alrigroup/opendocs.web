/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { createHash } from 'node:crypto';
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeSync,
} from 'node:fs';
import { join } from 'node:path';
import type { CachedDocument } from './types.js';

const MAX_DOC_BYTES = 5 * 1024 * 1024;

/** In-memory document cache with atomic per-repository disk persistence. */
export class DocStore {
  private readonly docs = new Map<string, CachedDocument>();
  private readonly dirty = new Set<string>();

  static key(divisionId: string, name: string): string {
    return `${divisionId}/${name}`;
  }

  /**
   * Restores documents that still match the persisted index digest.
   * Files that fail to parse, exceed the size cap or no longer match are deleted.
   */
  load(dir: string, expected: Map<string, string>): number {
    if (!existsSync(dir)) return 0;

    let loaded = 0;
    for (const division of safeDirectories(dir)) {
      for (const file of safeFiles(join(dir, division))) {
        if (!file.endsWith('.json')) continue;
        const name = file.slice(0, -'.json'.length);
        const path = join(dir, division, file);
        const key = DocStore.key(division, name);

        try {
          const json = readFileSync(path, 'utf8');
          const sha256 = digest(json);
          if (expected.get(key) !== sha256 || Buffer.byteLength(json) > MAX_DOC_BYTES) {
            rmSync(path, { force: true });
            continue;
          }
          JSON.parse(json);
          this.docs.set(key, {
            division_id: division,
            name,
            sha256,
            json,
            size: Buffer.byteLength(json),
            fetched_at: new Date().toISOString(),
          });
          loaded += 1;
        } catch {
          rmSync(path, { force: true });
        }
      }
    }

    this.dirty.clear();
    return loaded;
  }

  put(document: CachedDocument): void {
    const key = DocStore.key(document.division_id, document.name);
    const existing = this.docs.get(key);
    if (existing && existing.sha256 === document.sha256) return;
    this.docs.set(key, document);
    this.dirty.add(key);
  }

  get(divisionId: string, name: string): CachedDocument | undefined {
    return this.docs.get(DocStore.key(divisionId, name));
  }

  remove(divisionId: string, name: string): void {
    const key = DocStore.key(divisionId, name);
    if (this.docs.delete(key)) this.dirty.add(key);
  }

  count(): number {
    return this.docs.size;
  }

  keys(): string[] {
    return [...this.docs.keys()];
  }

  /** Drops every document that is not part of the current index. */
  retain(keys: Set<string>): void {
    for (const key of [...this.docs.keys()]) {
      if (!keys.has(key)) {
        this.docs.delete(key);
        this.dirty.add(key);
      }
    }
  }

  /** Writes changed documents atomically and deletes stale files. */
  persist(dir: string): void {
    mkdirSync(dir, { recursive: true });

    for (const key of this.dirty) {
      const [division, name] = key.split('/');
      if (!division || !name) continue;
      const target = join(dir, division, `${name}.json`);
      const document = this.docs.get(key);

      if (!document) {
        rmSync(target, { force: true });
        continue;
      }

      mkdirSync(join(dir, division), { recursive: true });
      writeFileAtomic(target, document.json);
    }
    this.dirty.clear();

    const valid = new Set([...this.docs.keys()]);
    for (const division of safeDirectories(dir)) {
      for (const file of safeFiles(join(dir, division))) {
        if (!file.endsWith('.json')) continue;
        const name = file.slice(0, -'.json'.length);
        if (!valid.has(DocStore.key(division, name))) {
          rmSync(join(dir, division, file), { force: true });
        }
      }
    }
  }
}

export function digest(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function writeFileAtomic(path: string, content: string): void {
  const temp = `${path}.tmp-${process.pid}`;
  const fd = openSync(temp, 'w');
  try {
    writeSync(fd, content);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(temp, path);
}

function safeDirectories(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && /^[a-z0-9-]+$/.test(entry.name))
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}

function safeFiles(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /^[A-Za-z0-9._-]+\.json$/.test(entry.name))
      .map((entry) => entry.name);
  } catch {
    return [];
  }
}
