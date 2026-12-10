/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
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
    <div className="mx-auto w-full max-w-5xl space-y-14">
      <section className="animate-rise relative overflow-hidden rounded-[2rem] border border-line px-6 py-16 sm:px-10 sm:py-20">
        <div className="grid-backdrop pointer-events-none absolute inset-0 opacity-50" aria-hidden="true" />
        <div
          aria-hidden="true"
          className="animate-float-slow pointer-events-none absolute -left-24 -top-24 h-64 w-64 rounded-full bg-strong/[0.06] blur-3xl"
        />
        <div
          aria-hidden="true"
          className="animate-float-slow pointer-events-none absolute -bottom-32 right-0 h-72 w-72 rounded-full bg-strong/[0.04] blur-3xl [animation-delay:-7s]"
        />

        <div className="relative space-y-6">
          <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.3em] text-faint">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-60" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
            </span>
            ALRI GROUP · Public documentation
          </p>

          <h1 className="max-w-3xl text-4xl font-bold leading-[1.02] tracking-tight text-strong sm:text-6xl">
            Every open-source project of the group, documented as a technical manual.
          </h1>

          <p className="max-w-xl text-[15px] leading-relaxed text-muted">
            Reference manuals, architecture notes and operational guides from every ALRI GROUP
            division, organized by project.
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <a
              href="#browse"
              className="group inline-flex items-center gap-2 rounded-xl bg-inverse px-4 py-2.5 text-sm font-medium text-on-inverse transition-all duration-200 hover:opacity-90 active:scale-[0.98]"
            >
              Browse documentation
              <ArrowUpRight
                size={15}
                className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              />
            </a>
            <a
              href="https://alrigroup.com"
              target="_blank"
              rel="noreferrer noopener"
              className="group inline-flex items-center gap-2 rounded-xl border border-line-strong px-4 py-2.5 text-sm text-body transition-all duration-200 hover:border-strong hover:text-strong active:scale-[0.98]"
            >
              alrigroup.com
              <ArrowUpRight
                size={14}
                className="text-faint transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-strong"
              />
            </a>
          </div>

          <dl className="flex flex-wrap gap-x-8 gap-y-4 border-t border-line pt-6 font-mono text-[11px]">
            <div>
              <dt className="uppercase tracking-[0.18em] text-faint">Divisions</dt>
              <dd className="mt-1 text-2xl font-semibold text-strong">{loading ? '—' : divisions}</dd>
            </div>
            <div>
              <dt className="uppercase tracking-[0.18em] text-faint">Projects</dt>
              <dd className="mt-1 text-2xl font-semibold text-strong">
                {loading ? '—' : repositories.length}
              </dd>
            </div>
            <div>
              <dt className="uppercase tracking-[0.18em] text-faint">Updated</dt>
              <dd className="mt-1 text-2xl font-semibold text-strong">
                {loading || !index
                  ? '—'
                  : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(
                      new Date(index.generated_at),
                    )}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      <section id="browse" className="scroll-mt-28 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-faint">Library</p>
            <h2 className="mt-1 text-2xl font-semibold tracking-tight text-strong">
              Browse by division
            </h2>
          </div>
          {!loading && repositories.length > 0 && (
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">
              {repositories.length} {repositories.length === 1 ? 'project' : 'projects'}
            </p>
          )}
        </div>

        {error && (
          <div className="animate-fade rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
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
              <div
                key={index_}
                className="h-36 animate-pulse rounded-2xl border border-line bg-surface"
                style={{ animationDelay: `${index_ * 90}ms` }}
              />
            ))}
          </div>
        )}

        {!loading && !error && repositories.length === 0 && (
          <p className="rounded-2xl border border-line bg-surface px-5 py-8 text-sm text-faint">
            No public repositories are documented yet.
          </p>
        )}

        {!loading && repositories.length > 0 && (
          <div className="space-y-10">
            {index?.divisions.map((division, divisionIndex) => (
              <div
                key={division.id}
                className="animate-rise space-y-3"
                style={{ animationDelay: `${divisionIndex * 80}ms` }}
              >
                <div className="flex items-center gap-3">
                  <h3 className="font-mono text-[10px] uppercase tracking-[0.22em] text-faint">
                    {division.name}
                  </h3>
                  <span className="h-px flex-1 bg-line" />
                  <span className="font-mono text-[10px] text-faint">
                    {division.repositories.length}
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {division.repositories.map((repository, repositoryIndex) => (
                    <a
                      key={repository.full_name}
                      href={repositoryHref(division.id, repository.name)}
                      className="card-lift group relative overflow-hidden rounded-2xl border border-line bg-surface px-4 py-4"
                      style={{ animationDelay: `${repositoryIndex * 60}ms` }}
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-strong/[0.05] to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                      />
                      <div className="relative flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1.5">
                          <p className="font-medium text-strong">{repository.title}</p>
                          <p className="line-clamp-2 text-[13px] leading-relaxed text-faint">
                            {repository.description ?? `Documentation for ${repository.full_name}.`}
                          </p>
                        </div>
                        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-line text-faint transition-all duration-300 group-hover:border-line-strong group-hover:bg-surface-strong group-hover:text-strong">
                          <ArrowUpRight
                            size={14}
                            className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                          />
                        </span>
                      </div>
                      <p className="relative mt-3 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-faint">
                        <span className="rounded border border-line px-1.5 py-0.5">
                          v{repository.version}
                        </span>
                        <span className="rounded border border-line px-1.5 py-0.5">
                          {repository.license}
                        </span>
                        <span className="truncate">{repository.team}</span>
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
