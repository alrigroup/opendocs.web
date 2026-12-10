/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

/**
 * Loopback GitHub simulator used by `npm run demo`.
 *
 * It speaks the three endpoints the worker needs, plus a raw endpoint for the browser:
 *   GET /orgs/:org/repos?per_page&page   -> repository list (ETag, 304)
 *   GET /repos/:owner/:repo/git/ref/heads/:branch -> { object: { sha } }
 *   GET /raw/:owner/:repo/:ref/alri-opendocs.arod -> manifest bytes (ETag, 304, CORS)
 *
 * ETag semantics mirror GitHub: `If-None-Match` with the current tag returns 304 with no body.
 */

import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const CORPUS_DIR = resolve(HERE, 'corpus');
const MANIFEST = 'alri-opendocs.arod';

const host = process.env.MOCK_GITHUB_HOST ?? '127.0.0.1';
const port = Number.parseInt(process.env.MOCK_GITHUB_PORT ?? '9681', 10);
const org = process.env.MOCK_GITHUB_ORG ?? 'alrigroup';

const corpusPath = join(CORPUS_DIR, 'corpus.json');
if (!existsSync(corpusPath)) {
  console.error(`[mock-github] missing ${corpusPath}; run "node dev/build-corpus.mjs" first.`);
  process.exit(1);
}

const corpus = JSON.parse(readFileSync(corpusPath, 'utf8'));

/** @type {Map<string, { full_name: string, ref: string, path: string, etag: string }>} */
const manifests = new Map();
for (const repo of corpus.repositories) {
  if (!repo.manifest) continue;
  const absolute = join(CORPUS_DIR, repo.manifest);
  const body = readFileSync(absolute);
  manifests.set(`${repo.full_name}@${repo.sha}`, {
    full_name: repo.full_name,
    ref: repo.sha,
    path: absolute,
    etag: `"${createHash('sha256').update(body).digest('hex')}"`,
  });
  manifests.set(`${repo.full_name}@${repo.default_branch}`, {
    full_name: repo.full_name,
    ref: repo.default_branch,
    path: absolute,
    etag: `"${createHash('sha256').update(body).digest('hex')}"`,
  });
}

const repoPageCache = new Map();

function reposPayload() {
  // Intentionally ignores ?type=public so the worker's own private/archived filter is exercised.
  return corpus.repositories.map((repo) => ({
    name: repo.name,
    full_name: repo.full_name,
    private: repo.private,
    archived: repo.archived,
    disabled: repo.disabled ?? false,
    visibility: repo.visibility,
    default_branch: repo.default_branch,
    description: repo.description ?? null,
    html_url: repo.html_url,
    pushed_at: repo.pushed_at ?? null,
  }));
}

function sendJson(response, status, payload, etag) {
  const body = `${JSON.stringify(payload, null, 2)}\n`;
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Content-Length', Buffer.byteLength(body));
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Expose-Headers', 'ETag, Content-Length');
  response.setHeader('Cache-Control', 'no-store');
  if (etag) response.setHeader('ETag', etag);
  response.end(body);
}

function notModified(response, etag) {
  response.statusCode = 304;
  response.setHeader('ETag', etag);
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Expose-Headers', 'ETag');
  response.end();
}

const server = createServer((request, response) => {
  const url = new URL(request.url ?? '/', `http://${host}:${port}`);
  const ifNoneMatch = request.headers['if-none-match'];

  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'If-None-Match, Accept, Content-Type',
      'Access-Control-Max-Age': '600',
    });
    response.end();
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { message: 'Method not allowed' });
    return;
  }

  const segments = url.pathname.split('/').filter(Boolean);

  // /orgs/:org/repos
  if (segments[0] === 'orgs' && segments[2] === 'repos') {
    if (segments[1] !== org) {
      sendJson(response, 404, { message: 'Not Found' });
      return;
    }
    const perPage = clampInt(url.searchParams.get('per_page'), 30, 1, 100);
    const page = clampInt(url.searchParams.get('page'), 1, 1, 1_000);
    const all = reposPayload();
    const paged = all.slice((page - 1) * perPage, page * perPage);

    const tagKey = `${perPage}:${page}`;
    const etag = `"${createHash('sha256').update(JSON.stringify(paged)).digest('hex')}"`;
    repoPageCache.set(tagKey, etag);

    if (ifNoneMatch === etag) {
      notModified(response, etag);
      return;
    }
    sendJson(response, 200, paged, etag);
    return;
  }

  // /repos/:owner/:repo/git/ref/heads/:branch
  if (segments[0] === 'repos' && segments[3] === 'git' && segments[4] === 'ref' && segments[5] === 'heads') {
    const fullName = `${segments[1]}/${segments[2]}`;
    const branch = decodeURIComponent(segments.slice(6).join('/'));
    const repo = corpus.repositories.find((candidate) => candidate.full_name === fullName);
    if (!repo) {
      sendJson(response, 404, { message: 'Not Found' });
      return;
    }
    sendJson(response, 200, {
      ref: `refs/heads/${branch}`,
      object: { sha: repo.sha, type: 'commit' },
    }, `"ref-${repo.sha}"`);
    return;
  }

  // /raw/:owner/:repo/:ref/alri-opendocs.arod
  if (segments[0] === 'raw') {
    const file = segments[segments.length - 1];
    const ref = segments.slice(3, -1).join('/');
    const fullName = `${segments[1]}/${segments[2]}`;
    const entry = manifests.get(`${fullName}@${ref}`);

    if (file !== MANIFEST || !entry) {
      sendJson(response, 404, { message: 'Not Found' });
      return;
    }

    if (ifNoneMatch === entry.etag) {
      notModified(response, entry.etag);
      return;
    }

    const body = readFileSync(entry.path);
    response.statusCode = 200;
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Content-Length', body.byteLength);
    response.setHeader('ETag', entry.etag);
    response.setHeader('Access-Control-Allow-Origin', '*');
    response.setHeader('Access-Control-Expose-Headers', 'ETag, Content-Length');
    response.setHeader('Cache-Control', 'no-store');
    response.end(request.method === 'HEAD' ? undefined : body);
    return;
  }

  sendJson(response, 404, { message: 'Not Found' });
});

server.listen(port, host, () => {
  console.log(`[mock-github] listening on http://${host}:${port}`);
  console.log(`[mock-github] org=${org} repos=${corpus.repositories.length} manifests=${manifests.size / 2}`);
});

process.on('SIGINT', () => server.close(() => process.exit(0)));
process.on('SIGTERM', () => server.close(() => process.exit(0)));

function clampInt(raw, fallback, min, max) {
  const value = Number.parseInt(raw ?? '', 10);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}
