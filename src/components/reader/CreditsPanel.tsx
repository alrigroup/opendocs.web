/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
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
      className="scroll-mt-24 space-y-4 rounded-2xl border border-white/10 bg-white/[0.02] p-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-zinc-600">Credits</p>
          <h2 id="credits-title" className="mt-1 text-xl font-semibold text-zinc-100">
            Ownership and provenance
          </h2>
        </div>
        <span
          className={
            owned
              ? 'inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-400'
              : 'inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/5 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-amber-400'
          }
        >
          {owned ? <FileCheck2 size={11} /> : <ShieldAlert size={11} />}
          {owned ? 'Declared ownership' : 'Unclaimed'}
        </span>
      </header>

      <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-white/10 px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">Asset owner</dt>
          <dd className="text-zinc-300">ALRI Group</dd>
        </div>

        <div className="rounded-xl border border-white/10 px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">Division</dt>
          <dd className="text-zinc-300">{metadata.division}</dd>
        </div>

        <div className="rounded-xl border border-white/10 px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">Maintainer team</dt>
          <dd className="text-zinc-300">{metadata.team}</dd>
        </div>

        <div className="rounded-xl border border-white/10 px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">Accountable lead</dt>
          <dd className="text-zinc-300">
            {lead ? (
              <a
                href={`https://github.com/${lead}`}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1 transition-colors hover:text-zinc-100"
              >
                <UserRound size={12} />@{lead}
              </a>
            ) : (
              <span className="text-amber-400">not declared</span>
            )}
          </dd>
        </div>

        <div className="rounded-xl border border-white/10 px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">
            Documentation updated
          </dt>
          <dd className="text-zinc-300">
            {docsUpdated ? (
              <time dateTime={docsUpdated.iso} title={docsUpdated.iso}>
                {docsUpdated.label}
                <span className="ml-1 text-zinc-500">({docsUpdated.relative})</span>
              </time>
            ) : (
              <span className="text-zinc-500">unknown</span>
            )}
          </dd>
        </div>

        <div className="rounded-xl border border-white/10 px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">Documentation commit</dt>
          <dd className="font-mono text-[13px] text-zinc-300">{docsCommit ?? 'unpinned'}</dd>
        </div>

        <div className="rounded-xl border border-white/10 px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">Document digest</dt>
          <dd className="font-mono text-[13px] text-zinc-300" title={sha256}>
            {shortHash(sha256, 10, 6)}
          </dd>
        </div>

        <div className="rounded-xl border border-white/10 px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">Ownership record</dt>
          <dd className="text-zinc-300">
            {ownership ? (
              <span className="font-mono text-[13px]" title={ownership.sha256}>
                {ownership.path} · {ownership.sha256.slice(0, 10)}
              </span>
            ) : (
              <span className="text-amber-400">no alri-responsibility.arord</span>
            )}
          </dd>
        </div>

        <div className="rounded-xl border border-white/10 px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">Contributors</dt>
          <dd>
            <a
              href={`https://github.com/${entry.full_name}/graphs/contributors`}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1 text-zinc-300 transition-colors hover:text-zinc-100"
            >
              View on GitHub <ExternalLink size={11} />
            </a>
          </dd>
        </div>
      </dl>

      <p className="text-[12px] leading-relaxed text-zinc-500">
        Ownership comes from <code className="font-mono text-zinc-400">alri-responsibility.arord</code> and is
        bound to this document by the digest above; the browser re-verifies the document SHA-256 before
        rendering. Attribution is resolved on GitHub and opened as a link, so no third-party origin is
        contacted by the portal.
      </p>
    </section>
  );
}
