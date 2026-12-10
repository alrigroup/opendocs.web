/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

/**
 * Builds the local demo corpus from real documentation.
 *
 * Each source is compiled with the real `opendocs-compiler` CLI, pinned to that repository's
 * current commit, so the manifests, source references and hashes are produced by the same code
 * path used in CI. `corpus.json` then describes the simulated organization, including decoy
 * repositories (private / archived / manifest-less) that the worker must refuse to index.
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const CORPUS_DIR = join(HERE, 'corpus');
const COMPILER_DIR = resolve(process.env.OPENDOCS_COMPILER_DIR ?? join(ROOT, '..', 'opendocs-compiler'));
const CLI = join(COMPILER_DIR, 'dist', 'cli.js');
const ORG = 'alrigroup';

const SOURCES = [
  { name: 'opendocs-compiler', dir: COMPILER_DIR, description: 'Compiles ALRI GROUP documentation into alri-opendocs.arod manifests.' },
  { name: 'opendocs.web', dir: ROOT, description: 'Public documentation portal and synchronization worker.' },
];

function run(command, args, options = {}) {
  return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options });
}

function commitOf(dir) {
  try {
    const sha = run('git', ['-C', dir, 'rev-parse', 'HEAD']).trim();
    if (/^[a-f0-9]{40}$/.test(sha)) return sha;
  } catch {
    // fall through to a deterministic pseudo-commit below
  }
  return createHash('sha256').update(dir).digest('hex').slice(0, 40);
}

if (!existsSync(CLI)) {
  console.log('[corpus] compiler build not found, building it…');
  run('npm', ['run', 'build'], { cwd: COMPILER_DIR, stdio: 'inherit' });
}

rmSync(CORPUS_DIR, { recursive: true, force: true });
mkdirSync(CORPUS_DIR, { recursive: true });

const repositories = [];

for (const source of SOURCES) {
  const manifestPath = join(source.name, 'alri-opendocs.arod');
  const outFile = join(CORPUS_DIR, manifestPath);
  mkdirSync(dirname(outFile), { recursive: true });

  const sha = commitOf(source.dir);
  console.log(`[corpus] compiling ${source.name} @ ${sha.slice(0, 12)}`);

  // The compiler resolves --out relative to the source root, so pass a relative path.
  run(process.execPath, [
    CLI,
    'compile',
    source.dir,
    '--out',
    relative(source.dir, outFile),
    '--ref',
    sha,
    '--repository',
    source.name,
    '--quiet',
  ]);

  const bytes = readFileSync(outFile);
  const manifest = JSON.parse(bytes.toString('utf8'));

  repositories.push({
    name: source.name,
    full_name: `${ORG}/${source.name}`,
    private: false,
    archived: false,
    disabled: false,
    visibility: 'public',
    default_branch: 'main',
    description: source.description,
    html_url: `https://github.com/${ORG}/${source.name}`,
    pushed_at: manifest.metadata.updated_at,
    sha,
    manifest: manifestPath,
    division: manifest.metadata.division,
    team: manifest.metadata.team,
    version: manifest.metadata.version,
    license: manifest.metadata.license,
    bytes: bytes.byteLength,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  });
}

// Decoys: the worker must ignore private, archived and manifest-less repositories.
const decoys = [
  {
    name: 'internal-runbooks',
    private: true,
    visibility: 'private',
    archived: false,
    description: 'Private operations runbooks (must never be indexed).',
    manifest: null,
  },
  {
    name: 'legacy-sdk',
    private: false,
    visibility: 'public',
    archived: true,
    description: 'Archived SDK kept for historical reference.',
    manifest: null,
  },
  {
    name: 'no-docs-yet',
    private: false,
    visibility: 'public',
    archived: false,
    description: 'Public repository that has not committed a manifest.',
    manifest: null,
  },
].map((decoy) => ({
  full_name: `${ORG}/${decoy.name}`,
  default_branch: 'main',
  html_url: `https://github.com/${ORG}/${decoy.name}`,
  pushed_at: null,
  sha: createHash('sha256').update(decoy.name).digest('hex').slice(0, 40),
  disabled: false,
  ...decoy,
}));

const corpus = {
  generated_at: new Date().toISOString(),
  org: ORG,
  repositories: [...repositories, ...decoys],
};

writeFileSync(join(CORPUS_DIR, 'corpus.json'), `${JSON.stringify(corpus, null, 2)}\n`, 'utf8');

console.log('[corpus] ready');
for (const repo of [...repositories, ...decoys]) {
  const flags = [
    repo.private ? 'private' : repo.visibility,
    repo.archived ? 'archived' : null,
    repo.manifest ? `${(repo.bytes / 1024).toFixed(1)} kB` : 'no manifest',
  ]
    .filter(Boolean)
    .join(', ');
  console.log(`  ${repo.full_name.padEnd(32)} ${flags}`);
}
