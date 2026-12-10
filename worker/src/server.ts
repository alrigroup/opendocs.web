/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { IndexStore } from './indexStore.js';

export interface HealthPayload {
  status: 'ok' | 'degraded';
  last_sync_at: string | null;
  last_sync_status: 'success' | 'error' | 'pending';
  circuit_breaker: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  indexed_repos: number;
}

export interface ServerOptions {
  health: () => HealthPayload;
  host: string;
  port: number;
}

const INDEX_PATH = '/arapi/opendocs/index.json';
const HEALTH_PATH = '/arapi/opendocs/health';

/** Read-only internal API consumed by ARWS at 127.0.0.1:9680. */
export function createApiServer(store: IndexStore, options: ServerOptions): Server {
  return createServer((request, response) => {
    const traceId = request.headers['x-alri-trace-id'];
    const headerValue = Array.isArray(traceId) ? traceId[0] : traceId;

    try {
      handle(request, response, store, options, headerValue ?? randomUUID());
    } catch {
      sendJson(response, 500, { error: 'internal_error' }, headerValue ?? randomUUID());
    }
  });
}

function handle(
  request: IncomingMessage,
  response: ServerResponse,
  store: IndexStore,
  options: ServerOptions,
  traceId: string,
): void {
  const method = request.method ?? 'GET';
  const url = new URL(request.url ?? '/', 'http://127.0.0.1');
  const path = url.pathname;

  if (path !== INDEX_PATH && path !== HEALTH_PATH) {
    sendJson(response, 404, { error: 'not_found' }, traceId);
    return;
  }

  if (method !== 'GET' && method !== 'HEAD') {
    response.setHeader('Allow', 'GET, HEAD');
    sendJson(response, 405, { error: 'method_not_allowed' }, traceId);
    return;
  }

  if (path === HEALTH_PATH) {
    const health = options.health();
    sendJson(response, 200, health, traceId, method === 'HEAD');
    return;
  }

  const json = store.getJson();
  if (!json) {
    sendJson(response, 503, { error: 'index_not_ready' }, traceId, method === 'HEAD');
    return;
  }

  const etag = store.getEtag();
  const ifNoneMatch = request.headers['if-none-match'];
  if (ifNoneMatch === etag) {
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
  if (method === 'HEAD') {
    response.end();
    return;
  }
  response.end(json);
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
