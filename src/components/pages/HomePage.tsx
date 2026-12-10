/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { ArrowUpRight } from 'lucide-react';
import { repositoryHref } from '../../hooks/useHashRoute';
import type { IndexPayload } from '../../types/arod';

interface HomePageProps {
  index: IndexPayload | null;
  loading: boolean;
  error?: string;
  onReload: () => void;
}

export function HomePage({ index, loading, error, onReload }: HomePageProps) {
  const repositories = index?.divisions.flatMap((division) => division.repositories) ?? [];
  const divisions = index?.divisions.length ?? 0;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-12">
      <section className="relative overflow-hidden rounded-3xl border border-line px-6 py-14">
        <div className="grid-backdrop pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="relative space-y-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-faint">
            ALRI GROUP · Open Documentation
          </p>
          <h1 className="max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight text-strong sm:text-5xl">
            Every open-source project of the group, documented as a technical manual.
          </h1>
          <p className="max-w-2xl text-[15px] leading-relaxed text-muted">
            OpenDocs publishes the public documentation of all ALRI GROUP divisions: README, reference
            manuals and technical notes, organized by division and project.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <a
              href="#browse"
              className="inline-flex items-center gap-1.5 rounded-xl bg-inverse px-4 py-2 text-sm font-medium text-on-inverse transition-colors hover:bg-inverse"
            >
              Browse documentation <ArrowUpRight size={15} />
            </a>
            <a
              href="https://github.com/alrigroup"
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong px-4 py-2 text-sm text-body transition-colors hover:bg-surface"
            >
              github.com/alrigroup
            </a>
          </div>

          <dl className="grid gap-3 pt-6 font-mono text-[11px] text-faint sm:grid-cols-2">
            <div className="rounded-xl border border-line px-3 py-2">
              <dt className="uppercase tracking-[0.18em] text-faint">Divisions</dt>
              <dd className="text-lg text-strong">{loading ? '—' : divisions}</dd>
            </div>
            <div className="rounded-xl border border-line px-3 py-2">
              <dt className="uppercase tracking-[0.18em] text-faint">Indexed projects</dt>
              <dd className="text-lg text-strong">{loading ? '—' : repositories.length}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section id="browse" className="scroll-mt-24 space-y-4">
        <h2 className="text-xl font-semibold text-strong">Browse by division</h2>

        {error && (
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
            <p>{error}</p>
            <button
              type="button"
              onClick={onReload}
              className="mt-2 rounded-lg border border-line-strong px-2.5 py-1 text-xs text-strong transition-colors hover:bg-surface"
            >
              Retry
            </button>
          </div>
        )}

        {loading && (
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((index_) => (
              <div key={index_} className="h-28 animate-pulse rounded-2xl border border-line bg-surface" />
            ))}
          </div>
        )}

        {!loading && !error && repositories.length === 0 && (
          <p className="rounded-2xl border border-line px-4 py-6 text-sm text-faint">
            No public repositories are documented yet.
          </p>
        )}

        {!loading && repositories.length > 0 && (
          <div className="space-y-8">
            {index?.divisions.map((division) => (
              <div key={division.id} className="space-y-3">
                <h3 className="font-mono text-[11px] uppercase tracking-[0.22em] text-faint">
                  {division.name}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {division.repositories.map((repository) => (
                    <a
                      key={repository.full_name}
                      href={repositoryHref(division.id, repository.name)}
                      className="group rounded-2xl border border-line px-4 py-3.5 transition-colors hover:border-line-strong hover:bg-surface"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="font-medium text-strong">{repository.title}</p>
                          <p className="text-sm text-faint">
                            {repository.description ?? `Documentation for ${repository.full_name}.`}
                          </p>
                        </div>
                        <ArrowUpRight
                          size={16}
                          className="mt-1 shrink-0 text-faint transition-colors group-hover:text-strong"
                        />
                      </div>
                      <p className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[10px] text-faint">
                        <span className="rounded border border-line px-1.5 py-0.5">v{repository.version}</span>
                        <span className="rounded border border-line px-1.5 py-0.5">{repository.license}</span>
                        <span>{repository.team}</span>
                      </p>
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
