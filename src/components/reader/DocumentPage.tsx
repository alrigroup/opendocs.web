/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect } from 'react';
import { repositoryHref } from '../../hooks/useHashRoute';
import type { ArodDocument, DocumentState, IndexRepository } from '../../types/arod';
import { stripHeadingNumber } from '../../utils/arod';
import { BlockStreamHost } from '../vue/BlockStreamHost';
import { CreditsPanel } from './CreditsPanel';
import { DocumentCover } from './DocumentCover';
import { ExecutiveSummary } from './ExecutiveSummary';
import { TableOfContents } from './TableOfContents';
import { IntegrityErrorPage } from '../pages/IntegrityErrorPage';

interface DocumentPageProps {
  entry: IndexRepository;
  state: DocumentState;
  /** Route anchor such as `chapter-overview`, `section-setup` or `credits`. */
  anchor?: string;
  onRetry: () => void;
  onExport: () => void;
}

interface FlatSection {
  chapterId: string;
  sectionId: string;
  title: string;
}

function flattenSections(document: ArodDocument): FlatSection[] {
  return document.chapters.flatMap((chapter) =>
    chapter.sections.map((section) => ({
      chapterId: chapter.id,
      sectionId: section.id,
      title: section.title,
    })),
  );
}

export function DocumentPage({ entry, state, anchor, onRetry, onExport }: DocumentPageProps) {
  useEffect(() => {
    if (!anchor || state.status !== 'verified') return;
    const target = window.document.getElementById(anchor);
    if (target) target.scrollIntoView({ block: 'start', behavior: 'auto' });
  }, [anchor, state.status]);

  if (state.status === 'loading' || state.status === 'idle') {
    return (
      <div className="space-y-4" aria-busy="true" aria-live="polite">
        <div className="h-8 w-2/3 animate-pulse rounded bg-surface" />
        <div className="h-4 w-1/3 animate-pulse rounded bg-surface" />
        <div className="h-40 animate-pulse rounded-2xl bg-surface" />
        <span className="sr-only">Downloading and verifying the documentation manifest…</span>
      </div>
    );
  }

  if (state.status === 'failed' || !state.document || !state.sha256) {
    return <IntegrityErrorPage entry={entry} state={state} onRetry={onRetry} />;
  }

  const document = state.document;
  const flat = flattenSections(document);

  return (
    <article className="mx-auto w-full max-w-4xl space-y-10">
      <div className="hidden border-b border-line pb-4 print:block">
        <p className="font-mono text-[9px] uppercase tracking-[0.2em]">
          ALRI GROUP · OpenDocs
        </p>
        <p className="mt-1 text-[11px]">
          {entry.full_name} · v{document.metadata.version} · {document.metadata.license} ·{' '}
          {document.metadata.status}
        </p>
        <p className="mt-0.5 break-all font-mono text-[9px]">sha256:{state.sha256}</p>
        <p className="break-all text-[9px]">{entry.github_url}</p>
      </div>

      <DocumentCover entry={entry} document={document} onExport={onExport} />
      <ExecutiveSummary document={document} />
      <TableOfContents divisionId={entry.division_id} repositoryName={entry.name} document={document} />

      {document.chapters.map((chapter) => (
        <section key={chapter.id} className="space-y-8">
          <header id={`chapter-${chapter.id}`} className="scroll-mt-24 border-b border-line pb-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-faint">
              Chapter {chapter.order}
              {chapter.category ? ` · ${chapter.category}` : ''}
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-strong">{chapter.title}</h2>
          </header>

          {chapter.sections.map((section) => {
            const globalIndex = flat.findIndex(
              (candidate) => candidate.chapterId === chapter.id && candidate.sectionId === section.id,
            );
            const previous = globalIndex > 0 ? flat[globalIndex - 1] : null;
            const next = globalIndex >= 0 && globalIndex < flat.length - 1 ? flat[globalIndex + 1] : null;

            return (
              <section
                key={section.id}
                id={`section-${section.id}`}
                className="scroll-mt-24 space-y-4"
                aria-labelledby={`section-title-${section.id}`}
              >
                <h3
                  id={`section-title-${section.id}`}
                  className="text-lg font-semibold tracking-tight text-strong"
                >
                  <span className="mr-2 font-mono text-[11px] text-faint">
                    {chapter.order}.{section.order}
                  </span>
                  {stripHeadingNumber(section.title)}
                </h3>

                <BlockStreamHost blocks={section.blocks} />

                {(previous || next) && (
                  <nav
                    aria-label={`Section navigation for ${section.title}`}
                    className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm print:hidden"
                  >
                    {previous ? (
                      <a
                        href={repositoryHref(entry.division_id, entry.name, `section-${previous.sectionId}`)}
                        className="inline-flex items-center gap-1.5 text-faint transition-colors hover:text-strong"
                      >
                        <ArrowLeft size={14} /> {previous.title}
                      </a>
                    ) : (
                      <span />
                    )}
                    {next ? (
                      <a
                        href={repositoryHref(entry.division_id, entry.name, `section-${next.sectionId}`)}
                        className="inline-flex items-center gap-1.5 text-muted transition-colors hover:text-strong"
                      >
                        {next.title} <ArrowRight size={14} />
                      </a>
                    ) : null}
                  </nav>
                )}
              </section>
            );
          })}
        </section>
      ))}

      <CreditsPanel entry={entry} document={document} sha256={state.sha256} />
    </article>
  );
}
