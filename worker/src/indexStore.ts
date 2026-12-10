/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname } from 'node:path';
import type { IndexPayload } from './types.js';

const EMPTY_PAYLOAD: IndexPayload = {
  schema_version: '1.0.0',
  generated_at: new Date(0).toISOString(),
  sync_interval_seconds: 0,
  divisions: [],
};

/** In-memory index with atomic disk persistence (temp + fsync + rename). */
export class IndexStore {
  private payload: IndexPayload | null = null;
  private json = '';
  private etag = '';

  /** Loads a previously persisted index. Returns false when absent or corrupt. */
  load(path: string): boolean {
    if (!existsSync(path)) return false;
    try {
      const raw = readFileSync(path, 'utf8');
      const parsed = JSON.parse(raw) as IndexPayload;
      if (parsed.schema_version !== '1.0.0' || !Array.isArray(parsed.divisions)) return false;
      this.setPayload(parsed, raw);
      return true;
    } catch {
      return false;
    }
  }

  update(payload: IndexPayload): void {
    this.setPayload(payload, undefined);
  }

  isReady(): boolean {
    return this.payload !== null;
  }

  getPayload(): IndexPayload | null {
    return this.payload;
  }

  getJson(): string | null {
    return this.payload ? this.json : null;
  }

  getEtag(): string {
    return this.etag;
  }

  getRepositoryCount(): number {
    if (!this.payload) return 0;
    return this.payload.divisions.reduce((total, division) => total + division.repositories.length, 0);
  }

  persist(path: string): void {
    if (!this.payload) return;
    mkdirSync(dirname(path), { recursive: true });
    const temp = `${path}.tmp-${process.pid}`;
    const fd = openSync(temp, 'w');
    try {
      writeSync(fd, this.json);
      fsyncSync(fd);
    } finally {
      closeSync(fd);
    }
    renameSync(temp, path);
  }

  private setPayload(payload: IndexPayload, rawJson: string | undefined): void {
    this.payload = payload;
    this.json = rawJson ?? `${JSON.stringify(payload, null, 2)}\n`;
    this.etag = `"${createHash('sha256').update(this.json).digest('hex')}"`;
  }
}

export function emptyPayload(): IndexPayload {
  return structuredClone(EMPTY_PAYLOAD);
}
