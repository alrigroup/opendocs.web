/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { ArodDocument, DocumentState, IndexRepository } from '../../types/arod';
import { BlockStreamHost } from '../vue/BlockStreamHost';
import { CreditsPanel } from './CreditsPanel';
import { DocumentCover } from './DocumentCover';
import { ExecutiveSummary } from './ExecutiveSummary';
import { TableOfContents } from './TableOfContents';
import { IntegrityErrorPage } from '../pages/IntegrityErrorPage';

interface DocumentPageProps {
  entry: IndexRepository;
  state: DocumentState;
  onRetry: () => void;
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

export function DocumentPage({ entry, state, onRetry }: DocumentPageProps) {
  if (state.status === 'loading' || state.status === 'idle') {
    return (
      <div className="space-y-4" aria-busy="true" aria-live="polite">
        <div className="h-8 w-2/3 animate-pulse rounded bg-white/5" />
        <div className="h-4 w-1/3 animate-pulse rounded bg-white/5" />
        <div className="h-40 animate-pulse rounded-2xl bg-white/[0.03]" />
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
      <DocumentCover entry={entry} document={document} sha256={state.sha256} />
      <ExecutiveSummary document={document} />
      <TableOfContents document={document} />

      {document.chapters.map((chapter) => (
        <section key={chapter.id} className="space-y-8">
          <header id={`chapter-${chapter.id}`} className="scroll-mt-24 border-b border-white/10 pb-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-zinc-600">
              Chapter {chapter.order}
              {chapter.category ? ` · ${chapter.category}` : ''}
            </p>
            <h2 className="mt-1 text-2xl font-semibold text-zinc-100">{chapter.title}</h2>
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
                  className="text-lg font-semibold tracking-tight text-zinc-200"
                >
                  <span className="mr-2 font-mono text-[11px] text-zinc-600">
                    {chapter.order}.{section.order}
                  </span>
                  {section.title}
                </h3>

                <BlockStreamHost blocks={section.blocks} />

                {(previous || next) && (
                  <nav
                    aria-label={`Section navigation for ${section.title}`}
                    className="flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-4 text-sm"
                  >
                    {previous ? (
                      <a
                        href={`#section-${previous.sectionId}`}
                        className="inline-flex items-center gap-1.5 text-zinc-500 transition-colors hover:text-zinc-200"
                      >
                        <ArrowLeft size={14} /> {previous.title}
                      </a>
                    ) : (
                      <span />
                    )}
                    {next ? (
                      <a
                        href={`#section-${next.sectionId}`}
                        className="inline-flex items-center gap-1.5 text-zinc-400 transition-colors hover:text-zinc-100"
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
