/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

/*
 * ALRIOS entry point for the OpenDocs worker.
 *
 * The supervisor extracts the package to `<arcore>/programfiles/<app>` and runs
 * it as a child process with no app-specific environment. This launcher derives
 * the persistent data directory from its own location so the worker can keep
 * its index, cache and the root-only `github-token` file outside the package.
 */

import { existsSync, mkdirSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(here, '..');
const arcoreRoot = resolve(appRoot, '..', '..');
const arcoreData = resolve(arcoreRoot, 'data');

/* Mirror the supervisor's data-dir precedence: when /var/lib/alrios/data
 * exists, that is the only writable Landlock root, so the launcher must use
 * it too instead of assuming <arcore>/data. */
const supervisorDataBase = existsSync('/var/lib/alrios/data')
  ? '/var/lib/alrios/data'
  : arcoreData;
const derivedDataDir = resolve(supervisorDataBase, basename(appRoot));

if (!process.env.OPENDOCS_DATA_DIR) {
  process.env.OPENDOCS_DATA_DIR = derivedDataDir;
  try {
    mkdirSync(derivedDataDir, { recursive: true, mode: 0o700 });
  } catch {
    /* The supervisor creates it before spawning; ignore races/permissions. */
  }
}

if (!process.env.OPENDOCS_SCHEMA_DIR) {
  const bundledSchema = resolve(here, 'schema');
  if (existsSync(bundledSchema)) process.env.OPENDOCS_SCHEMA_DIR = bundledSchema;
}

await import('./dist/index.js');
