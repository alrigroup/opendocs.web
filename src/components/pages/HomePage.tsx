/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { ArrowDown, ArrowUpRight } from 'lucide-react';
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
  const licenses = Array.from(new Set(repositories.map((repository) => repository.license)));

  const updated = index?.generated_at
    ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(
        new Date(index.generated_at),
      )
    : '—';

  const status = loading ? 'syncing' : error ? 'unavailable' : 'current';
  const statusColor =
    status === 'current' ? 'bg-emerald-500' : status === 'syncing' ? 'bg-amber-500' : 'bg-red-500';

  return (
    <div className="mx-auto w-full max-w-6xl">
      {/* Editorial masthead: a library index, not a marketing hero. */}
      <header className="animate-rise border-b border-line pb-12 pt-2 sm:pb-16">
        <div className="grid gap-10 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <p className="flex items-center gap-2.5 font-mono text-[10px] uppercase tracking-[0.24em] text-faint">
              <span className="h-px w-6 bg-line-strong" aria-hidden="true" />
              ALRI GROUP · Documentation index
            </p>

            <h1 className="mt-6 max-w-xl text-[2rem] font-semibold leading-[1.08] tracking-[-0.02em] text-strong sm:text-[2.9rem]">
              Technical manuals for
              <br className="hidden sm:block" /> every project we publish.
            </h1>

            <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-muted">
              Architecture decisions, API contracts and operating guides from every ALRI GROUP
              division, published as versioned and digest-verified documents.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-x-7 gap-y-3">
              <a
                href="#browse"
                className="group inline-flex items-center gap-2 text-sm font-medium text-strong"
              >
                <span className="border-b border-line-strong pb-0.5 transition-colors duration-300 group-hover:border-strong">
                  Browse the library
                </span>
                <ArrowDown
                  size={15}
                  className="text-faint transition-all duration-300 group-hover:translate-y-0.5 group-hover:text-strong"
                />
              </a>
              <a
                href="https://alrigroup.com"
                target="_blank"
                rel="noreferrer noopener"
                className="group inline-flex items-center gap-1.5 text-sm text-muted transition-colors hover:text-strong"
              >
                alrigroup.com
                <ArrowUpRight
                  size={14}
                  className="text-faint transition-all duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-strong"
                />
              </a>
            </div>
          </div>

          <aside className="lg:col-span-5">
            <div className="lg:border-l lg:border-line lg:pl-8">
              <div className="flex items-center justify-between">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-faint">Index</p>
                <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-faint">
                  <span className={`h-1.5 w-1.5 rounded-full ${statusColor}`} aria-hidden="true" />
                  {status}
                </p>
              </div>

              <dl className="mt-3 border-t border-line">
                <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">
                    Divisions
                  </dt>
                  <dd className="text-sm tabular-nums text-strong">{loading ? '—' : divisions}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">
                    Projects
                  </dt>
                  <dd className="text-sm tabular-nums text-strong">
                    {loading ? '—' : repositories.length}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">
                    License
                  </dt>
                  <dd className="font-mono text-[11px] uppercase tracking-[0.06em] text-strong">
                    {loading ? '—' : licenses.length > 0 ? licenses.join(' · ') : 'none'}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5">
                  <dt className="font-mono text-[10px] uppercase tracking-[0.18em] text-faint">
                    Last indexed
                  </dt>
                  <dd className="text-sm tabular-nums text-strong">{loading ? '—' : updated}</dd>
                </div>
              </dl>

              <p className="mt-4 max-w-xs text-[12px] leading-relaxed text-faint">
                Each document is checked against its published SHA-256 digest before it renders.
              </p>
            </div>
          </aside>
        </div>
      </header>

      <section id="browse" className="scroll-mt-28 pt-12">
        <div className="flex flex-wrap items-end justify-between gap-3 pb-5">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-faint">Library</p>
            <h2 className="mt-1.5 text-xl font-semibold tracking-tight text-strong sm:text-2xl">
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
          <div className="animate-fade mb-6 rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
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
          <div className="border-t border-line">
            {[0, 1, 2].map((index_) => (
              <div
                key={index_}
                className="flex animate-pulse items-center gap-4 border-b border-line py-6"
                style={{ animationDelay: `${index_ * 90}ms` }}
              >
                <div className="h-4 w-48 rounded bg-surface-strong" />
                <div className="ml-auto h-4 w-24 rounded bg-surface" />
              </div>
            ))}
          </div>
        )}

        {!loading && !error && repositories.length === 0 && (
          <p className="border-t border-line py-8 text-sm text-faint">
            No public repositories are documented yet.
          </p>
        )}

        {!loading && !error && repositories.length > 0 && (
          <div className="space-y-10">
            {index?.divisions.map((division, divisionIndex) => (
              <div
                key={division.id}
                className="animate-rise"
                style={{ animationDelay: `${divisionIndex * 80}ms` }}
              >
                <div className="flex items-center gap-3 pb-2.5">
                  <span className="font-mono text-[10px] tabular-nums text-faint">
                    {String(divisionIndex + 1).padStart(2, '0')}
                  </span>
                  <h3 className="font-mono text-[10px] uppercase tracking-[0.22em] text-body">
                    {division.name}
                  </h3>
                  <span className="h-px flex-1 bg-line" />
                  <span className="font-mono text-[10px] tabular-nums text-faint">
                    {division.repositories.length}
                  </span>
                </div>

                <ul className="border-t border-line">
                  {division.repositories.map((repository) => (
                    <li key={repository.full_name}>
                      <a
                        href={repositoryHref(division.id, repository.name)}
                        className="group grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 border-b border-line py-4 transition-colors duration-200 hover:bg-surface sm:py-5"
                      >
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                            <span className="text-[15px] font-medium text-strong">
                              {repository.title}
                            </span>
                            <span className="font-mono text-[10px] text-faint">
                              v{repository.version}
                            </span>
                          </p>
                          <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-faint sm:line-clamp-1">
                            {repository.description ?? `Documentation for ${repository.full_name}.`}
                          </p>
                        </div>

                        <div className="flex items-center gap-3 sm:gap-4">
                          <span className="hidden font-mono text-[10px] uppercase tracking-[0.16em] text-faint md:inline">
                            {repository.team}
                          </span>
                          <span className="font-mono text-[10px] text-faint">
                            {repository.license}
                          </span>
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line text-faint transition-all duration-300 group-hover:border-line-strong group-hover:bg-surface-strong group-hover:text-strong">
                            <ArrowUpRight
                              size={14}
                              className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                            />
                          </span>
                        </div>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
