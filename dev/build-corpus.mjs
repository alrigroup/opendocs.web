/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

/**
 * Builds the local demo corpus from real documentation.
 *
 * Every git repository under the ALRI GROUP application directory that ships a README.md is
 * compiled with the real `opendocs-compiler` CLI and pinned to its current commit, so the
 * manifests, source references and hashes come from the same code path used in CI.
 *
 * Repositories that already ship `alri-responsibility.arord` use it as-is. The rest get a
 * generated fixture under `dev/ownership/<repo>/`, parsed by the real strict grammar, so the
 * demo never edits third-party repositories and never bypasses validation. `corpus.json` then
 * describes the simulated organization, including decoy repositories (private / archived /
 * manifest-less) that the worker must refuse to index.
 *
 * Visibility is never invented. Only repositories listed in `dev/public-repositories.json` (or
 * OPENDOCS_DEMO_PUBLIC) are exposed as public; every other local checkout is listed as private so
 * the worker's own filter is exercised. Production reads GitHub's `visibility` field instead.
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const CORPUS_DIR = join(HERE, 'corpus');
const COMPILER_DIR = resolve(process.env.OPENDOCS_COMPILER_DIR ?? join(ROOT, '..', 'opendocs-compiler'));
const APPS_DIR = dirname(COMPILER_DIR);
const CLI = join(COMPILER_DIR, 'dist', 'cli.js');
const ORG = 'alrigroup';

const DEFAULT_DIVISION = 'ALRI Development';
const DEFAULT_TEAM_SLUG = 'core-infrastructure';
const DEFAULT_TEAM_NAME = 'Core Infrastructure';
const DEMO_LEAD = process.env.OPENDOCS_DEMO_LEAD ?? 'alexsanderalri';
const OWNERSHIP_DIR = join(HERE, 'ownership');
const EXCLUDED = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'tmp', 'temp']);

function readPublicRepositories() {
  const fromEnv = process.env.OPENDOCS_DEMO_PUBLIC;
  if (fromEnv !== undefined) {
    return new Set(
      fromEnv
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean),
    );
  }

  const configPath = join(HERE, 'public-repositories.json');
  if (!existsSync(configPath)) return new Set();
  const config = JSON.parse(readFileSync(configPath, 'utf8'));
  return new Set(Array.isArray(config.repositories) ? config.repositories : []);
}

const PUBLIC_REPOSITORIES = readPublicRepositories();

function licenseFor(name) {
  return name.endsWith('.web') ? 'ARGLR' : 'ARGLP';
}

function run(command, args, options = {}) {
  return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options });
}

function commitOf(dir) {
  const sha = run('git', ['-C', dir, 'rev-parse', 'HEAD']).trim();
  if (!/^[a-f0-9]{40}$/.test(sha)) throw new Error(`cannot resolve commit for ${dir}`);
  return sha;
}

/** A repository is a candidate when it is a git checkout with a README at its root. */
function isCandidate(dir) {
  return existsSync(join(dir, '.git')) && existsSync(join(dir, 'README.md'));
}

function discoverRepositories() {
  const roots = (process.env.OPENDOCS_DEMO_ROOTS ?? APPS_DIR)
    .split(':')
    .map((entry) => resolve(entry.trim()))
    .filter((entry) => existsSync(entry));

  const found = [];
  for (const root of roots) {
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.') || EXCLUDED.has(entry.name)) continue;
      const dir = join(root, entry.name);
      if (!isCandidate(dir)) continue;
      found.push({ name: entry.name, dir });
    }
  }

  return found.sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

if (!existsSync(CLI)) {
  console.log('[corpus] compiler build not found, building it…');
  run('npm', ['run', 'build'], { cwd: COMPILER_DIR, stdio: 'inherit' });
}

rmSync(CORPUS_DIR, { recursive: true, force: true });
rmSync(OWNERSHIP_DIR, { recursive: true, force: true });
mkdirSync(CORPUS_DIR, { recursive: true });
mkdirSync(OWNERSHIP_DIR, { recursive: true });

const { stringifyArord } = await import(pathToFileURL(join(COMPILER_DIR, 'dist', 'core', 'arord.js')).href);

/**
 * Repositories that already ship a committed record keep it. The rest get a generated
 * fixture under dev/ownership/<repo>/ so the demo can exercise the strict parser without
 * editing third-party repositories. The manifest records the basename it hashed, so the
 * fixture is never mistaken for a committed declaration.
 */
function resolveOwnership(source) {
  const committed = join(source.dir, 'alri-responsibility.arord');
  if (existsSync(committed)) return { path: committed, generated: false };

  const directory = join(OWNERSHIP_DIR, source.name);
  mkdirSync(directory, { recursive: true });
  const path = join(directory, 'alri-responsibility.arord');
  writeFileSync(
    path,
    stringifyArord({
      repository: source.name,
      company: 'ALRI Group',
      division: DEFAULT_DIVISION,
      license: licenseFor(source.name),
      team: DEFAULT_TEAM_SLUG,
      teamName: DEFAULT_TEAM_NAME,
      lead: DEMO_LEAD,
      maintainers: [DEMO_LEAD],
      reviewers: [],
      note: 'Demo fixture: this repository has not committed its own record yet.',
    }),
    'utf8',
  );
  return { path, generated: true };
}

const repositories = [];
const skipped = [];
const privateRepositories = [];

for (const source of discoverRepositories()) {
  if (!PUBLIC_REPOSITORIES.has(source.name)) {
    privateRepositories.push({
      name: source.name,
      full_name: `${ORG}/${source.name}`,
      private: true,
      visibility: 'private',
      archived: false,
      disabled: false,
      description: 'Private repository (must never be indexed).',
      manifest: null,
      default_branch: 'main',
      html_url: `https://github.com/${ORG}/${source.name}`,
      pushed_at: null,
      sha: commitOf(source.dir),
    });
    continue;
  }

  const manifestPath = join(source.name, 'alri-opendocs.arod');
  const outFile = join(CORPUS_DIR, manifestPath);
  mkdirSync(dirname(outFile), { recursive: true });

  const sha = commitOf(source.dir);
  const ownership = resolveOwnership(source);

  try {
    run(process.execPath, [
      CLI,
      'compile',
      source.dir,
      '--out',
      // The compiler resolves --out against the repository root, so pass a relative path.
      relative(source.dir, outFile),
      '--ref',
      sha,
      '--repository',
      source.name,
      '--ownership',
      relative(ROOT, ownership.path),
      '--quiet',
    ]);
  } catch (error) {
    const detail = String(error.stderr ?? error.message)
      .split('\n')
      .filter(Boolean)[0];
    skipped.push({ name: source.name, detail });
    rmSync(dirname(outFile), { recursive: true, force: true });
    continue;
  }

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
    description: manifest.metadata.description ?? null,
    html_url: `https://github.com/${ORG}/${source.name}`,
    pushed_at: manifest.metadata.updated_at,
    sha,
    manifest: manifestPath,
    division: manifest.metadata.division,
    team: manifest.metadata.team,
    lead: manifest.metadata.lead ?? null,
    ownership_path: manifest.source?.ownership?.path ?? null,
    ownership_sha256: manifest.source?.ownership?.sha256 ?? null,
    docs_updated_at: manifest.source?.docs_updated_at ?? null,
    version: manifest.metadata.version,
    license: manifest.metadata.license,
    bytes: bytes.byteLength,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  });

  console.log(
    `[corpus] ${source.name.padEnd(22)} ${manifest.metadata.division.padEnd(16)} ` +
      `${(bytes.byteLength / 1024).toFixed(1)} kB`,
  );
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
  repositories: [...repositories, ...privateRepositories, ...decoys],
};

writeFileSync(join(CORPUS_DIR, 'corpus.json'), `${JSON.stringify(corpus, null, 2)}\n`, 'utf8');

const divisions = new Set(repositories.map((repo) => repo.division));
console.log(
  `[corpus] ready: ${repositories.length} public repositories in ${divisions.size} division(s), ` +
    `${privateRepositories.length} private + ${decoys.length} decoys hidden`,
);

for (const entry of skipped) {
  console.log(`  skipped ${entry.name.padEnd(22)} ${entry.detail}`);
}
