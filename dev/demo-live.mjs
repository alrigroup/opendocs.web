/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

/**
 * Local demo against the real GitHub organization.
 *
 *   npm run demo:live
 *
 * Starts the real worker in live mode (api.github.com + raw.githubusercontent.com) and the Vite
 * dev server. No simulator and no corpus: every repository listed by the organization is read
 * from GitHub, the manifest digest is verified before parsing and the ownership record is enforced
 * exactly as in production.
 *
 * Authentication is optional for public repositories, but the unauthenticated REST limit is 60
 * requests per hour and one sync costs two requests per repository. Export `OPENDOCS_GITHUB_TOKEN`
 * (read-only, public repositories) for the 5,000 requests per hour limit.
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

const WORKER_PORT = Number.parseInt(process.env.OPENDOCS_PORT ?? '9680', 10);
const VITE_PORT = Number.parseInt(process.env.VITE_PORT ?? '5173', 10);
const ORG = process.env.OPENDOCS_ORG ?? 'alrigroup';
const INTERVAL_MS = process.env.OPENDOCS_SYNC_INTERVAL_MS ?? '300000';

const children = [];
let shuttingDown = false;

function start(name, command, args, env = {}) {
  const child = spawn(command, args, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    stdio: 'inherit',
  });
  child.on('exit', (code) => {
    if (!shuttingDown && code !== 0) {
      console.error(`\n[${name}] exited with code ${code}. Stopping.`);
      shutdown(code ?? 1);
    }
  });
  children.push(child);
  return child;
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children.reverse()) {
    if (child.exitCode === null) child.kill('SIGTERM');
  }
  setTimeout(() => process.exit(code), 500);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

async function waitFor(url, label, attempts = 120) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1_500) });
      if (response.ok) return;
    } catch {
      // not ready yet
    }
    await new Promise((resolve_) => setTimeout(resolve_, 500));
  }
  throw new Error(`${label} did not become ready at ${url}`);
}

function run(command, args) {
  return new Promise((resolve_, reject) => {
    const child = spawn(command, args, { cwd: ROOT, stdio: 'inherit', env: process.env });
    child.on('exit', (code) => (code === 0 ? resolve_() : reject(new Error(`${command} exited with ${code}`))));
  });
}

async function main() {
  if (!existsSync(join(ROOT, 'node_modules', 'vite'))) {
    throw new Error('Dependencies are missing. Run "npm ci" first.');
  }

  const token = process.env.OPENDOCS_GITHUB_TOKEN ?? process.env.GITHUB_TOKEN;
  if (!token) {
    console.warn(
      '[demo:live] no OPENDOCS_GITHUB_TOKEN: using the unauthenticated GitHub API (60 requests/hour).',
    );
  }

  await run('npm', ['run', '--silent', 'build:worker']);

  start('worker', process.execPath, [join('worker', 'dist', 'index.js')], {
    OPENDOCS_ORG: ORG,
    OPENDOCS_GITHUB_TOKEN: token ?? '',
    OPENDOCS_DATA_DIR: join('dev', '.state-live'),
    OPENDOCS_PORT: String(WORKER_PORT),
    OPENDOCS_SYNC_INTERVAL_MS: INTERVAL_MS,
    OPENDOCS_LOG_LEVEL: process.env.OPENDOCS_LOG_LEVEL ?? 'INFO',
  });
  await waitFor(`http://127.0.0.1:${WORKER_PORT}/arapi/opendocs/index.json`, 'worker');

  const index = await fetch(`http://127.0.0.1:${WORKER_PORT}/arapi/opendocs/index.json`).then((response) =>
    response.json(),
  );
  const indexed = index.divisions.flatMap((division) => division.repositories);

  start('vite', 'npm', ['run', '--silent', 'dev', '--', '--port', String(VITE_PORT)]);

  console.log('\n──────────────────────────────────────────────────────────────');
  console.log(` OpenDocs live demo · ${ORG} (github.com)`);
  console.log(`  portal        http://127.0.0.1:${VITE_PORT}/`);
  console.log(`  index API     http://127.0.0.1:${WORKER_PORT}/arapi/opendocs/index.json`);
  console.log(`  health        http://127.0.0.1:${WORKER_PORT}/arapi/opendocs/health`);
  console.log(`  indexed       ${indexed.length} repositories in ${index.divisions.length} division(s)`);
  for (const repository of indexed) {
    console.log(`     • ${repository.full_name}  v${repository.version}  ${repository.sha256.slice(0, 12)}…`);
    console.log(`       http://127.0.0.1:${VITE_PORT}/#/docs/${repository.division_id}/${repository.name}`);
  }
  console.log('  Ctrl+C stops everything.');
  console.log('──────────────────────────────────────────────────────────────\n');
}

main().catch((error) => {
  console.error(`[demo:live] ${error.message}`);
  shutdown(1);
});
