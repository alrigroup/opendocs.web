/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { ArrowDown, Clock, Download, ExternalLink, UserRound } from 'lucide-react';
import { repositoryHref } from '../../hooks/useHashRoute';
import type { ArodDocument, IndexRepository } from '../../types/arod';
import { formatInstant } from '../../utils/time';

interface DocumentCoverProps {
  entry: IndexRepository;
  document: ArodDocument;
  onExport: () => void;
}

export function DocumentCover({ entry, document, onExport }: DocumentCoverProps) {
  const { metadata } = document;
  const lead = metadata.lead ?? entry.lead;
  const docsUpdated = formatInstant(document.source?.docs_updated_at ?? metadata.updated_at);

  return (
    <header id="document-cover" className="animate-rise scroll-mt-24 space-y-5 border-b border-line pb-8">
      <nav
        aria-label="Breadcrumb"
        className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-faint lg:hidden"
      >
        <a href="#/" className="transition-colors hover:text-body">
          ALRI GROUP
        </a>
        <span aria-hidden="true">/</span>
        <span>{metadata.division}</span>
        <span aria-hidden="true">/</span>
        <span className="text-muted">{metadata.repository}</span>
      </nav>

      <div className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight text-strong sm:text-4xl">{metadata.title}</h1>
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span className="rounded-full border border-line px-2 py-0.5 text-muted">v{metadata.version}</span>
          <span className="rounded-full border border-line px-2 py-0.5 text-muted">{metadata.license}</span>
          <span className="rounded-full border border-sky-500/25 bg-sky-500/5 px-2 py-0.5 text-sky-700 dark:text-sky-400">
            {metadata.status}
          </span>
        </div>
      </div>

      {metadata.description && <p className="max-w-3xl text-[15px] text-muted">{metadata.description}</p>}

      <dl className="grid grid-cols-2 gap-2 text-sm sm:gap-3 lg:grid-cols-3">
        <div className="rounded-xl border border-line px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Division</dt>
          <dd className="text-body">{metadata.division}</dd>
        </div>
        <div className="rounded-xl border border-line px-3 py-2">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Maintainer Team</dt>
          <dd className="text-body">{metadata.team}</dd>
        </div>
        <div className="col-span-2 rounded-xl border border-line px-3 py-2 sm:col-span-1">
          <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">Lead</dt>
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
      </dl>

      <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
        {docsUpdated && (
          <time
            dateTime={docsUpdated.iso}
            title={docsUpdated.iso}
            className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-faint"
          >
            <Clock size={11} />
            docs updated {docsUpdated.relative}
          </time>
        )}
        <a
          href={entry.github_url}
          target="_blank"
          rel="noreferrer noopener"
          className="group inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-muted transition-all duration-200 hover:border-line-strong hover:bg-surface hover:text-strong active:scale-[0.98]"
        >
          Open on GitHub
          <ExternalLink
            size={11}
            className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          />
        </a>
        <a
          href={repositoryHref(entry.division_id, entry.name, 'credits')}
          className="group inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-muted transition-all duration-200 hover:border-line-strong hover:bg-surface hover:text-strong active:scale-[0.98]"
        >
          Ownership and credits
          <ArrowDown
            size={11}
            className="transition-transform duration-300 group-hover:translate-y-0.5"
          />
        </a>
        <button
          type="button"
          onClick={onExport}
          className="group inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-surface px-2.5 py-1 text-body transition-all duration-200 hover:border-strong hover:bg-surface-strong hover:text-strong active:scale-[0.98] print:hidden"
        >
          Export
          <Download
            size={11}
            className="transition-transform duration-300 group-hover:translate-y-0.5"
          />
        </button>
      </div>
    </header>
  );
}
