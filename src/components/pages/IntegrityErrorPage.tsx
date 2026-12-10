/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { AlertTriangle, RefreshCw, ShieldX } from 'lucide-react';
import type { DocumentState, IndexRepository } from '../../types/arod';

interface IntegrityErrorPageProps {
  entry: IndexRepository;
  state: DocumentState;
  onRetry: () => void;
}

const MESSAGES: Record<string, { title: string; detail: string; icon: 'shield' | 'warning' }> = {
  hash_mismatch: {
    title: 'Integrity verification failed',
    detail:
      'The served document does not match the SHA-256 digest published by ALRI GROUP. The document was discarded without being parsed.',
    icon: 'shield',
  },
  unsafe_url: {
    title: 'Untrusted manifest source',
    detail: 'The index pointed to an endpoint outside the documentation API. The request was blocked.',
    icon: 'shield',
  },
  invalid_schema: {
    title: 'Unsupported manifest',
    detail: 'The document is valid JSON but does not match the OpenDocs schema. Nothing was rendered.',
    icon: 'warning',
  },
  invalid_json: {
    title: 'Malformed manifest',
    detail: 'The served document is not valid UTF-8 JSON. Nothing was rendered.',
    icon: 'warning',
  },
  too_large: {
    title: 'Manifest too large',
    detail: 'The document exceeds the 5 MiB limit enforced by the portal and by the worker.',
    icon: 'warning',
  },
  not_found: {
    title: 'Document not indexed',
    detail:
      'The synchronization worker does not serve this document. It may be private, archived or missing a committed manifest.',
    icon: 'warning',
  },
  http: {
    title: 'Document unavailable',
    detail: 'The documentation service returned an unsuccessful response.',
    icon: 'warning',
  },
  network: {
    title: 'Network error',
    detail: 'The portal could not reach the documentation service. Check your connection and try again.',
    icon: 'warning',
  },
  crypto_unavailable: {
    title: 'Secure connection required',
    detail:
      'This browser cannot compute SHA-256 in the current context, so the document cannot be verified. Open the portal over HTTPS (or on localhost) and try again.',
    icon: 'shield',
  },
};

export function IntegrityErrorPage({ entry, state, onRetry }: IntegrityErrorPageProps) {
  const failure = state.failure ?? 'network';
  const message = MESSAGES[failure] ?? MESSAGES.network;

  return (
    <section
      aria-live="assertive"
      className="mx-auto w-full max-w-2xl rounded-2xl border border-rose-500/25 bg-rose-500/5 px-5 py-6"
    >
      <div className="flex items-start gap-3">
        {message.icon === 'shield' ? (
          <ShieldX className="mt-0.5 text-rose-700 dark:text-rose-400" size={20} />
        ) : (
          <AlertTriangle className="mt-0.5 text-amber-700 dark:text-amber-400" size={20} />
        )}
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-strong">{message.title}</h2>
          <p className="text-sm text-muted">{message.detail}</p>
          <dl className="space-y-1 font-mono text-[11px] text-faint">
            <div>
              <dt className="inline text-faint">repository: </dt>
              <dd className="inline">{entry.full_name}</dd>
            </div>
            <div>
              <dt className="inline text-faint">expected: </dt>
              <dd className="inline">{entry.sha256.slice(0, 24)}…</dd>
            </div>
            {state.detail && (
              <div>
                <dt className="inline text-faint">detail: </dt>
                <dd className="inline">{state.detail}</dd>
              </div>
            )}
          </dl>
          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong px-3 py-1.5 text-sm text-strong transition-colors hover:bg-surface"
            >
              <RefreshCw size={14} /> Retry verification
            </button>
            <a
              href={entry.github_url}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 text-sm text-muted transition-colors hover:text-strong"
            >
              Inspect on GitHub
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
