/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

/**
 * Local, fully offline demo of the OpenDocs stack.
 *
 *   1. compiles real documentation into `dev/corpus/*.arod` with the real compiler CLI;
 *   2. starts a loopback GitHub simulator on :9681 (org listing, refs, raw bytes with ETags);
 *   3. starts the real worker on :9680 in local-simulator mode;
 *   4. starts the Vite dev server on :5173 with the local manifest allowlist enabled.
 *
 * Nothing leaves the machine: the worker talks to 127.0.0.1 and the browser resolves
 * manifest URLs against 127.0.0.1. The integrity gate (SHA-256 before parsing) runs unchanged.
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');

const MOCK_PORT = Number.parseInt(process.env.MOCK_GITHUB_PORT ?? '9681', 10);
const WORKER_PORT = Number.parseInt(process.env.OPENDOCS_PORT ?? '9680', 10);
const VITE_PORT = Number.parseInt(process.env.VITE_PORT ?? '5173', 10);

const LOCAL_ORIGIN = `http://127.0.0.1:${MOCK_PORT}`;
const children = [];
let shuttingDown = false;

function log(source, line) {
  process.stdout.write(`[${source}] ${line}\n`);
}

function start(name, command, args, options = {}) {
  const child = spawn(command, args, {
    cwd: ROOT,
    env: { ...process.env, ...options.env },
    stdio: options.pipe ? ['ignore', 'pipe', 'pipe'] : 'inherit',
  });

  if (options.pipe) {
    for (const stream of [child.stdout, child.stderr]) {
      let buffer = '';
      stream.setEncoding('utf8');
      stream.on('data', (chunk) => {
        buffer += chunk;
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) if (line.trim()) log(name, line);
      });
    }
  }

  child.on('exit', (code) => {
    if (!shuttingDown && code !== 0) {
      console.error(`\n[${name}] exited with code ${code}. Stopping demo.`);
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

async function waitFor(url, label, attempts = 60) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1_000) });
      if (response.ok) return;
    } catch {
      // not ready yet
    }
    await new Promise((resolve_) => setTimeout(resolve_, 250));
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

  await run(process.execPath, [join('dev', 'build-corpus.mjs')]);
  await run('npm', ['run', '--silent', 'build:worker']);

  start('mock-github', process.execPath, [join('dev', 'mock-github.mjs')], {
    pipe: true,
    env: { MOCK_GITHUB_PORT: String(MOCK_PORT) },
  });
  await waitFor(`${LOCAL_ORIGIN}/orgs/alrigroup/repos?per_page=1&page=1`, 'github simulator');

  start('worker', process.execPath, [join('worker', 'dist', 'index.js')], {
    pipe: true,
    env: {
      OPENDOCS_LOCAL_GITHUB_URL: LOCAL_ORIGIN,
      OPENDOCS_ALLOW_LOCAL_SOURCE: '1',
      OPENDOCS_DATA_DIR: join('dev', '.state'),
      OPENDOCS_PORT: String(WORKER_PORT),
      OPENDOCS_SYNC_INTERVAL_MS: process.env.OPENDOCS_SYNC_INTERVAL_MS ?? '30000',
      OPENDOCS_LOG_LEVEL: process.env.OPENDOCS_LOG_LEVEL ?? 'INFO',
    },
  });
  await waitFor(`http://127.0.0.1:${WORKER_PORT}/arapi/opendocs/index.json`, 'worker', 80);

  const index = await fetch(`http://127.0.0.1:${WORKER_PORT}/arapi/opendocs/index.json`).then((response) =>
    response.json(),
  );
  const indexed = index.divisions.flatMap((division) => division.repositories);

  start('vite', 'npm', ['run', '--silent', 'dev', '--', '--port', String(VITE_PORT)], {
    env: {
      VITE_LOCAL_DOCS: '1',
      VITE_LOCAL_DOCS_ORIGIN: LOCAL_ORIGIN,
    },
  });

  console.log('\n──────────────────────────────────────────────────────────────');
  console.log(' OpenDocs local demo');
  console.log(`  portal        http://127.0.0.1:${VITE_PORT}/`);
  console.log(`  index API     http://127.0.0.1:${WORKER_PORT}/arapi/opendocs/index.json`);
  console.log(`  health        http://127.0.0.1:${WORKER_PORT}/arapi/opendocs/health`);
  console.log(`  mock GitHub   ${LOCAL_ORIGIN}`);
  console.log(`  indexed       ${indexed.length} repositories in ${index.divisions.length} division(s)`);
  for (const repository of indexed) {
    console.log(`     • ${repository.full_name}  v${repository.version}  ${repository.sha256.slice(0, 12)}…`);
    console.log(`       http://127.0.0.1:${VITE_PORT}/#/docs/${repository.division_id}/${repository.name}`);
  }
  console.log('  Ctrl+C stops everything.');
  console.log('──────────────────────────────────────────────────────────────\n');
}

main().catch((error) => {
  console.error(`[demo] ${error.message}`);
  shutdown(1);
});
