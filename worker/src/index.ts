/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { join } from 'node:path';
import { loadConfig } from './config.js';
import { DocStore } from './docStore.js';
import { GitHubClient } from './githubApi.js';
import { IndexStore } from './indexStore.js';
import { log } from './logger.js';
import { createApiServer, type HealthPayload } from './server.js';
import { CircuitBreaker, SyncEngine } from './sync.js';
import { ManifestValidator } from './validator.js';

function main(): void {
  const config = loadConfig();
  const validator = new ManifestValidator(config.schemaDir);
  const store = new IndexStore();
  const docs = new DocStore();
  const indexPath = join(config.dataDir, 'index.json');
  const docsDir = join(config.dataDir, 'docs');

  const breaker = new CircuitBreaker(5, 30_000);
  let lastSyncAt: string | null = null;
  let lastSyncStatus: 'success' | 'error' | 'pending' = 'pending';
  let syncing = false;

  if (store.load(indexPath)) {
    const expected = new Map<string, string>();
    for (const division of store.getPayload()?.divisions ?? []) {
      for (const repository of division.repositories) {
        expected.set(DocStore.key(division.id, repository.name), repository.sha256);
      }
    }
    const restoredDocs = docs.load(docsDir, expected);
    log('INFO', 'index restored from disk', {
      path: indexPath,
      repos: store.getRepositoryCount(),
      docs: restoredDocs,
      generated_at: store.getPayload()?.generated_at,
    });
  } else {
    log('WARN', 'no persisted index found; waiting for first sync');
  }

  const client = new GitHubClient({
    org: config.org,
    timeoutMs: config.requestTimeoutMs,
    endpoints: config.endpoints,
    ...(config.token ? { token: config.token } : {}),
  });

  const engine = new SyncEngine({
    api: client,
    validator,
    docs,
    intervalSeconds: Math.round(config.intervalMs / 1000),
    maxRepos: config.maxRepos,
    requireOwnership: config.requireOwnership,
  });
  engine.seed(store.getPayload());

  const health = (): HealthPayload => ({
    status: lastSyncStatus === 'success' ? 'ok' : 'degraded',
    last_sync_at: lastSyncAt,
    last_sync_status: lastSyncStatus,
    sync_interval_seconds: Math.round(config.intervalMs / 1000),
    circuit_breaker: breaker.state,
    indexed_repos: store.getRepositoryCount(),
    cached_docs_count: docs.count(),
    require_ownership: config.requireOwnership,
    declared_ownership: (store.getPayload()?.divisions ?? [])
      .flatMap((division) => division.repositories)
      .filter((repository) => repository.ownership_sha256 !== null).length,
  });

  const server = createApiServer(store, docs, { health, host: config.host, port: config.port });

  server.on('error', (error: NodeJS.ErrnoException) => {
    log('ERROR', 'http server error', { code: error.code, message: error.message });
    process.exitCode = 1;
  });

  server.listen(config.port, config.host, () => {
    log('INFO', 'worker listening', {
      host: config.host,
      port: config.port,
      org: config.org,
      interval_ms: config.intervalMs,
      token_configured: Boolean(config.token),
      github_mode: config.endpoints.local ? 'local-simulator' : 'live',
      github_api: config.endpoints.api,
    });
  });

  const runOnce = async (): Promise<void> => {
    if (syncing) {
      log('DEBUG', 'sync already running; skipping tick');
      return;
    }
    if (!breaker.allow()) {
      log('WARN', 'sync skipped: circuit breaker open', { state: breaker.state });
      return;
    }

    syncing = true;
    try {
      const result = await engine.run();
      docs.retain(
        new Set(
          result.payload.divisions.flatMap((division) =>
            division.repositories.map((repository) => DocStore.key(division.id, repository.name)),
          ),
        ),
      );
      store.update(result.payload);
      store.persist(indexPath);
      docs.persist(docsDir);
      lastSyncAt = result.payload.generated_at;
      lastSyncStatus = 'success';
      breaker.recordSuccess();

      log('INFO', 'sync complete', {
        ...result.stats,
        divisions: result.payload.divisions.length,
        cached_docs: docs.count(),
      });
      for (const warning of result.warnings) {
        log('WARN', 'sync warning', { detail: warning });
      }
    } catch (error) {
      lastSyncStatus = 'error';
      breaker.recordFailure();
      log('ERROR', 'sync failed', {
        message: (error as Error).message,
        circuit: breaker.state,
      });
    } finally {
      syncing = false;
    }
  };

  void runOnce();
  const timer = setInterval(() => void runOnce(), config.intervalMs);

  const shutdown = (signal: string): void => {
    log('INFO', 'shutting down', { signal });
    clearInterval(timer);
    server.close(() => {
      log('INFO', 'shutdown complete');
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5_000).unref();
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main();
