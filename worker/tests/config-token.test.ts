/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const TOKEN = 'ghp_abcdefghijklmnopqrstuvwxyz0123456789';
const OTHER = 'ghp_zyxwvutsrqponmlkjihgfedcba9876543210';

const tempDirs: string[] = [];

function makeDataDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'opendocs-token-'));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) rmSync(dir, { recursive: true, force: true });
});

describe('worker token loading', () => {
  it('reads github-token from the data directory', () => {
    const dataDir = makeDataDir();
    writeFileSync(join(dataDir, 'github-token'), `${TOKEN}\n`);

    const config = loadConfig({ OPENDOCS_DATA_DIR: dataDir });

    expect(config.token).toBe(TOKEN);
    expect(config.dataDir).toBe(dataDir);
  });

  it('prefers the environment token over the file', () => {
    const dataDir = makeDataDir();
    writeFileSync(join(dataDir, 'github-token'), `${TOKEN}\n`);

    const config = loadConfig({
      OPENDOCS_DATA_DIR: dataDir,
      OPENDOCS_GITHUB_TOKEN: OTHER,
    });

    expect(config.token).toBe(OTHER);
  });

  it('honors an explicit token file path', () => {
    const dataDir = makeDataDir();
    const other = makeDataDir();
    writeFileSync(join(other, 'custom-token'), TOKEN);

    const config = loadConfig({
      OPENDOCS_DATA_DIR: dataDir,
      OPENDOCS_GITHUB_TOKEN_FILE: join(other, 'custom-token'),
    });

    expect(config.token).toBe(TOKEN);
  });

  it('treats a missing token file as unauthenticated', () => {
    const config = loadConfig({ OPENDOCS_DATA_DIR: makeDataDir() });

    expect(config.token).toBeUndefined();
  });

  it('rejects a malformed token file', () => {
    const dataDir = makeDataDir();
    writeFileSync(join(dataDir, 'github-token'), 'not a token\n');

    expect(() => loadConfig({ OPENDOCS_DATA_DIR: dataDir })).toThrow(/malformed/);
  });

  it('rejects an unreadable token file that is not ENOENT', () => {
    const dataDir = makeDataDir();

    expect(() =>
      loadConfig({
        OPENDOCS_DATA_DIR: dataDir,
        OPENDOCS_GITHUB_TOKEN_FILE: dataDir,
      }),
    ).toThrow(/not readable/);
  });
});
