/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { ExternalLink, FileCheck2, ShieldAlert, UserRound } from 'lucide-react';
import type { ArodDocument, IndexRepository } from '../../types/arod';
import { shortHash } from '../../utils/sanitize';
import { formatInstant, shortCommit } from '../../utils/time';

interface CreditsPanelProps {
  entry: IndexRepository;
  document: ArodDocument;
  sha256: string;
}

/**
 * Ownership, provenance and contributor credits.
 *
 * Every value here is either served by the worker (index + verified manifest) or a link to
 * GitHub. The portal never fetches github.com, so credits cannot leak a request or break the
 * `connect-src 'self'` policy.
 */
export function CreditsPanel({ entry, document, sha256 }: CreditsPanelProps) {
  const { metadata, source } = document;
  const lead = metadata.lead ?? entry.lead;
  const docsUpdated = formatInstant(source?.docs_updated_at ?? metadata.updated_at);
  const docsCommit = shortCommit(source?.docs_ref) ?? shortCommit(entry.ref);
  const ownership = source?.ownership;
  const owned = Boolean(entry.ownership_sha256 ?? ownership?.sha256);

  return (
    <section
      id="credits"
      aria-labelledby="credits-title"
      className="scroll-mt-24 space-y-4 rounded-2xl border border-line bg-surface p-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-faint">Credits</p>
          <h2 id="credits-title" className="mt-1 text-xl font-semibold text-strong">
            Ownership and provenance
          </h2>
        </div>
        <span
          className={
            owned
              ? 'inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-700 dark:text-emerald-400'
              : 'inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-amber-700 dark:text-amber-400'
          }
        >
          {owned ? <FileCheck2 size={11} /> : <ShieldAlert size={11} />}
          {owned ? 'Declared ownership' : 'Unclaimed'}
        </span>
      </header>

      <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-line px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Asset owner</dt>
          <dd className="text-body">ALRI Group</dd>
        </div>

        <div className="rounded-xl border border-line px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Division</dt>
          <dd className="text-body">{metadata.division}</dd>
        </div>

        <div className="rounded-xl border border-line px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Maintainer team</dt>
          <dd className="text-body">{metadata.team}</dd>
        </div>

        <div className="rounded-xl border border-line px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Accountable lead</dt>
          <dd className="text-body">
            {lead ? (
              <a
                href={`https://github.com/${lead}`}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 transition-colors hover:text-strong"
              >
                <UserRound size={12} />@{lead}
              </a>
            ) : (
              <span className="text-amber-700 dark:text-amber-400">not declared</span>
            )}
          </dd>
        </div>

        <div className="rounded-xl border border-line px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">
            Documentation updated
          </dt>
          <dd className="text-body">
            {docsUpdated ? (
              <time dateTime={docsUpdated.iso} title={docsUpdated.iso}>
                {docsUpdated.label}
                <span className="ml-1 text-faint">({docsUpdated.relative})</span>
              </time>
            ) : (
              <span className="text-faint">unknown</span>
            )}
          </dd>
        </div>

        <div className="rounded-xl border border-line px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Documentation commit</dt>
          <dd className="font-mono text-[13px] text-body">{docsCommit ?? 'unpinned'}</dd>
        </div>

        <div className="rounded-xl border border-line px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Document digest</dt>
          <dd className="font-mono text-[13px] text-body" title={sha256}>
            {shortHash(sha256, 10, 6)}
          </dd>
        </div>

        <div className="rounded-xl border border-line px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Ownership record</dt>
          <dd className="text-body">
            {ownership ? (
              <span className="font-mono text-[13px]" title={ownership.sha256}>
                {ownership.path} · {ownership.sha256.slice(0, 10)}
              </span>
            ) : (
              <span className="text-amber-700 dark:text-amber-400">no alri-responsibility.arord</span>
            )}
          </dd>
        </div>

        <div className="rounded-xl border border-line px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Contributors</dt>
          <dd>
            <a
              href={`https://github.com/${entry.full_name}/graphs/contributors`}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 text-body transition-colors hover:text-strong"
            >
              View on GitHub <ExternalLink size={11} />
            </a>
          </dd>
        </div>
      </dl>

      <p className="text-[12px] leading-relaxed text-faint">
        Ownership is declared in <code className="font-mono text-muted">alri-responsibility.arord</code> and
        bound to this document by the digest above. Contributors are listed on GitHub.
      </p>
    </section>
  );
}
