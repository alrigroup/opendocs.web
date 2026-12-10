/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { ExternalLink, ShieldCheck, UserRound } from 'lucide-react';
import type { ArodDocument, IndexRepository } from '../../types/arod';
import { shortHash } from '../../utils/sanitize';
import { formatInstant } from '../../utils/time';

interface DocumentCoverProps {
  entry: IndexRepository;
  document: ArodDocument;
  sha256: string;
}

export function DocumentCover({ entry, document, sha256 }: DocumentCoverProps) {
  const { metadata } = document;
  const lead = metadata.lead ?? entry.lead;
  const docsUpdated = formatInstant(document.source?.docs_updated_at ?? metadata.updated_at);

  return (
    <header className="space-y-5 border-b border-white/10 pb-8">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-zinc-500">
        <a href="#/" className="transition-colors hover:text-zinc-300">
          ALRI GROUP
        </a>
        <span aria-hidden="true">/</span>
        <span>{metadata.division}</span>
        <span aria-hidden="true">/</span>
        <span className="text-zinc-400">{metadata.repository}</span>
      </nav>

      <div className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight text-zinc-100 sm:text-4xl">{metadata.title}</h1>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span className="rounded-full border border-white/10 px-2 py-0.5 text-zinc-400">v{metadata.version}</span>
          <span className="rounded-full border border-white/10 px-2 py-0.5 text-zinc-400">{metadata.license}</span>
          <span className="rounded-full border border-sky-500/25 bg-sky-500/5 px-2 py-0.5 text-sky-400">
            {metadata.status}
          </span>
          <span className="rounded-full border border-emerald-500/25 bg-emerald-500/5 px-2 py-0.5 text-emerald-400">
            <ShieldCheck size={11} className="mr-1 inline" />
            SHA-256 verified
          </span>
        </div>
      </div>

      {metadata.description && <p className="max-w-3xl text-[15px] text-zinc-400">{metadata.description}</p>}

      <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-xl border border-white/10 px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">Division</dt>
          <dd className="text-zinc-300">{metadata.division}</dd>
        </div>
        <div className="rounded-xl border border-white/10 px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">Maintainer Team</dt>
          <dd className="text-zinc-300">{metadata.team}</dd>
        </div>
        <div className="rounded-xl border border-white/10 px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-600">Lead</dt>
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
      </dl>

      <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-zinc-500">
        <span title={sha256}>SHA-256 {shortHash(sha256, 10, 6)}</span>
        <span aria-hidden="true">·</span>
        <span>ref {entry.ref.slice(0, 12)}</span>
        {docsUpdated && (
          <>
            <span aria-hidden="true">·</span>
            <time dateTime={docsUpdated.iso} title={docsUpdated.iso} className="text-zinc-500">
              docs {docsUpdated.relative}
            </time>
          </>
        )}
        <a
          href={entry.github_url}
          target="_blank"
          rel="noreferrer noopener"
          className="inline-flex items-center gap-1 text-zinc-400 transition-colors hover:text-zinc-100"
        >
          Open on GitHub <ExternalLink size={11} />
        </a>
      </div>
    </header>
  );
}
