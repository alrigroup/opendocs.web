/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { ArrowUpRight, BookOpen, ShieldCheck, Workflow } from 'lucide-react';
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
      <section className="relative overflow-hidden rounded-3xl border border-white/10 px-6 py-14">
        <div className="grid-backdrop pointer-events-none absolute inset-0 opacity-40" aria-hidden="true" />
        <div className="relative space-y-5">
          <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-zinc-500">
            ALRI GROUP · Open Documentation
          </p>
          <h1 className="max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight text-zinc-50 sm:text-5xl">
            Every open-source project of the group, documented as a technical manual.
          </h1>
          <p className="max-w-2xl text-[15px] leading-relaxed text-zinc-400">
            OpenDocs publishes the public documentation of all ALRI GROUP divisions. Every manifest is
            compiled in CI, pinned to a commit and verified in your browser with SHA-256 before a single
            block is rendered.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <a
              href="#browse"
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 px-4 py-2 text-sm font-medium text-black transition-colors hover:bg-white"
            >
              Browse documentation <ArrowUpRight size={15} />
            </a>
            <a
              href="https://github.com/alrigroup"
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-4 py-2 text-sm text-zinc-300 transition-colors hover:bg-white/5"
            >
              github.com/alrigroup
            </a>
          </div>

          <dl className="grid gap-3 pt-6 font-mono text-[11px] text-zinc-500 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 px-3 py-2">
              <dt className="uppercase tracking-[0.18em] text-zinc-600">Divisions</dt>
              <dd className="text-lg text-zinc-200">{loading ? '—' : divisions}</dd>
            </div>
            <div className="rounded-xl border border-white/10 px-3 py-2">
              <dt className="uppercase tracking-[0.18em] text-zinc-600">Indexed projects</dt>
              <dd className="text-lg text-zinc-200">{loading ? '—' : repositories.length}</dd>
            </div>
            <div className="rounded-xl border border-white/10 px-3 py-2">
              <dt className="uppercase tracking-[0.18em] text-zinc-600">Refresh interval</dt>
              <dd className="text-lg text-zinc-200">{index ? `${index.sync_interval_seconds}s` : '—'}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section id="browse" className="scroll-mt-24 space-y-4">
        <h2 className="text-xl font-semibold text-zinc-100">Browse by division</h2>

        {error && (
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-sm text-amber-300">
            <p>{error}</p>
            <button
              type="button"
              onClick={onReload}
              className="mt-2 rounded-lg border border-white/15 px-2.5 py-1 text-xs text-zinc-200 transition-colors hover:bg-white/5"
            >
              Retry
            </button>
          </div>
        )}

        {loading && (
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((index_) => (
              <div key={index_} className="h-28 animate-pulse rounded-2xl border border-white/5 bg-white/[0.02]" />
            ))}
          </div>
        )}

        {!loading && !error && repositories.length === 0 && (
          <p className="rounded-2xl border border-white/10 px-4 py-6 text-sm text-zinc-500">
            No repositories are indexed yet. The synchronization worker scans the organization every 60
            seconds; repositories without a committed <code className="font-mono">alri-opendocs.arod</code>{' '}
            are intentionally ignored.
          </p>
        )}

        {!loading && repositories.length > 0 && (
          <div className="space-y-8">
            {index?.divisions.map((division) => (
              <div key={division.id} className="space-y-3">
                <h3 className="font-mono text-[11px] uppercase tracking-[0.22em] text-zinc-500">
                  {division.name}
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  {division.repositories.map((repository) => (
                    <a
                      key={repository.full_name}
                      href={repositoryHref(division.id, repository.name)}
                      className="group rounded-2xl border border-white/10 px-4 py-3.5 transition-colors hover:border-white/25 hover:bg-white/[0.03]"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <p className="font-medium text-zinc-100">{repository.title}</p>
                          <p className="text-sm text-zinc-500">
                            {repository.description ?? `Documentation for ${repository.full_name}.`}
                          </p>
                        </div>
                        <ArrowUpRight
                          size={16}
                          className="mt-1 shrink-0 text-zinc-600 transition-colors group-hover:text-zinc-200"
                        />
                      </div>
                      <p className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[10px] text-zinc-600">
                        <span className="rounded border border-white/10 px-1.5 py-0.5">v{repository.version}</span>
                        <span className="rounded border border-white/10 px-1.5 py-0.5">{repository.license}</span>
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

      <section className="grid gap-3 sm:grid-cols-3">
        {[
          {
            icon: BookOpen,
            title: 'Compiled in CI',
            text: 'Each repository turns README, DOCS and /docs into a strict manifest on every push.',
          },
          {
            icon: ShieldCheck,
            title: 'Verified in your browser',
            text: 'The portal downloads the manifest from GitHub and validates its SHA-256 before parsing.',
          },
          {
            icon: Workflow,
            title: 'Synced every 60s',
            text: 'The worker indexes the public organization with ETags and never touches private repositories.',
          },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-2xl border border-white/10 px-4 py-4">
            <Icon size={18} className="text-zinc-500" />
            <p className="mt-2 text-sm font-medium text-zinc-200">{title}</p>
            <p className="mt-1 text-sm text-zinc-500">{text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
