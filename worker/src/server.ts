/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { DocStore } from './docStore.js';
import type { IndexStore } from './indexStore.js';

export interface HealthPayload {
  status: 'ok' | 'degraded';
  last_sync_at: string | null;
  last_sync_status: 'success' | 'error' | 'pending';
  sync_interval_seconds: number;
  circuit_breaker: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  indexed_repos: number;
  cached_docs_count: number;
  /** Whether a manifest without a bound ownership record is rejected. */
  require_ownership: boolean;
  /** Repositories currently indexed with a declared ownership record. */
  declared_ownership: number;
}

export interface ServerOptions {
  health: () => HealthPayload;
  host: string;
  port: number;
}

export const INDEX_PATH = '/arapi/opendocs/index.json';
export const HEALTH_PATH = '/arapi/opendocs/health';
export const DOCS_PREFIX = '/arapi/opendocs/docs/';

/** Slugs accepted for `:division` and `:repo`; traversal sequences can never match. */
const DIVISION_SLUG = /^[a-z0-9-]{1,64}$/;
const REPOSITORY_SLUG = /^[A-Za-z0-9._-]{1,128}$/;

/** Read-only internal API consumed by ARWS at 127.0.0.1:9680. */
export function createApiServer(store: IndexStore, docs: DocStore, options: ServerOptions): Server {
  return createServer((request, response) => {
    const traceId = request.headers['x-alri-trace-id'];
    const headerValue = Array.isArray(traceId) ? traceId[0] : traceId;

    try {
      handle(request, response, store, docs, options, headerValue ?? randomUUID());
    } catch {
      sendJson(response, 500, { error: 'internal_error' }, headerValue ?? randomUUID());
    }
  });
}

function handle(
  request: IncomingMessage,
  response: ServerResponse,
  store: IndexStore,
  docs: DocStore,
  options: ServerOptions,
  traceId: string,
): void {
  const method = request.method ?? 'GET';
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  const path = url.pathname;
  const isDocs = path.startsWith(DOCS_PREFIX);

  if (path !== INDEX_PATH && path !== HEALTH_PATH && !isDocs) {
    sendJson(response, 404, { error: 'not_found' }, traceId);
    return;
  }

  if (method !== 'GET' && method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    sendJson(response, 405, { error: 'method_not_allowed' }, traceId);
    return;
  }

  if (path === HEALTH_PATH) {
    sendJson(response, 200, options.health(), traceId, method === 'HEAD');
    return;
  }

  if (isDocs) {
    serveDocument(request, response, docs, path.slice(DOCS_PREFIX.length), traceId, method === 'HEAD');
    return;
  }

  serveIndex(request, response, store, traceId, method === 'HEAD');
}

function serveIndex(
  request: IncomingMessage,
  response: ServerResponse,
  store: IndexStore,
  traceId: string,
  headOnly: boolean,
): void {
  const json = store.getJson();
  if (!json) {
    sendJson(response, 503, { error: 'index_not_ready' }, traceId, headOnly);
    return;
  }

  const etag = store.getEtag();
  if (matchesEtag(request.headers['if-none-match'], etag)) {
    response.statusCode = 304;
    response.setHeader('ETag', etag);
    response.setHeader('Cache-Control', 'public, max-age=15');
    response.setHeader('X-ALRI-Trace-ID', traceId);
    response.end();
    return;
  }

  response.statusCode = 200;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Content-Length', Buffer.byteLength(json));
  response.setHeader('Cache-Control', 'public, max-age=15');
  response.setHeader('ETag', etag);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-ALRI-Trace-ID', traceId);
  response.end(headOnly ? undefined : json);
}

function serveDocument(
  request: IncomingMessage,
  response: ServerResponse,
  docs: DocStore,
  rest: string,
  traceId: string,
  headOnly: boolean,
): void {
  const segments = rest.split('/');
  if (segments.length !== 2) {
    sendJson(response, 404, { error: 'not_found' }, traceId, headOnly);
    return;
  }

  const [divisionId, name] = segments;
  if (!DIVISION_SLUG.test(divisionId) || !REPOSITORY_SLUG.test(name) || isDotSegment(name)) {
    sendJson(response, 404, { error: 'not_found' }, traceId, headOnly);
    return;
  }

  const document = docs.get(divisionId, name);
  if (!document) {
    sendJson(response, 404, { error: 'not_found' }, traceId, headOnly);
    return;
  }

  const etag = `"${document.sha256}"`;
  response.setHeader('ETag', etag);
  response.setHeader('Cache-Control', 'public, max-age=30');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-ALRI-Trace-ID', traceId);

  if (matchesEtag(request.headers['if-none-match'], etag)) {
    response.statusCode = 304;
    response.end();
    return;
  }

  response.statusCode = 200;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Content-Length', document.size);
  response.end(headOnly ? undefined : document.json);
}

/** Accepts a comma-separated list and weak validators, as real HTTP clients send them. */
function matchesEtag(header: string | string[] | undefined, etag: string): boolean {
  if (!header) return false;
  const values = Array.isArray(header) ? header : header.split(',');
  const wanted = etag.replace(/^W\//, '');
  return values.some((value) => value.trim().replace(/^W\//, '') === wanted || value.trim() === '*');
}

function isDotSegment(value: string): boolean {
  return value === '.' || value === '..';
}

function sendJson(
  response: ServerResponse,
  status: number,
  payload: unknown,
  traceId: string,
  headOnly = false,
): void {
  const body = `${JSON.stringify(payload)}\n`;
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Content-Length', Buffer.byteLength(body));
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-ALRI-Trace-ID', traceId);
  response.end(headOnly ? undefined : body);
}
