/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { ArrowLeft, ArrowUpRight, UserRound } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { repositoryHref } from '../../hooks/useHashRoute';
import type { ArodDocument, IndexRepository } from '../../types/arod';
import { cn } from '../../utils/cn';

interface DocumentRailProps {
  entry: IndexRepository;
  document?: ArodDocument;
}

/** Desktop-only, project-scoped navigation. Replaces the global division tree inside a document. */
export function DocumentRail({ entry, document }: DocumentRailProps) {
  const [active, setActive] = useState('');

  useEffect(() => {
    if (!document) return;
    let frame = 0;

    const measure = (): void => {
      frame = 0;
      const ids = [
        'document-cover',
        ...document.chapters.flatMap((chapter) => [
          `chapter-${chapter.id}`,
          ...chapter.sections.map((section) => `section-${section.id}`),
        ]),
        'credits',
      ];
      let current = ids[0];
      for (const id of ids) {
        const element = window.document.getElementById(id);
        if (element && element.getBoundingClientRect().top <= 140) current = id;
      }
      setActive(current);
    };

    const schedule = (): void => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [document]);

  return (
    <aside className="sticky top-24 hidden max-h-[calc(100vh-7rem)] w-[268px] shrink-0 flex-col gap-5 overflow-y-auto pb-10 pr-1 print:hidden lg:flex">
      <a
        href="#/"
        className="group inline-flex shrink-0 items-center gap-2 px-2 font-mono text-[10px] uppercase tracking-[0.18em] text-faint transition-colors hover:text-strong"
      >
        <ArrowLeft size={13} className="transition-transform duration-300 group-hover:-translate-x-1" />
        All projects
      </a>

      <div className="shrink-0 rounded-2xl border border-line bg-surface p-4">
        <p className="font-mono text-[9px] uppercase tracking-[0.18em] text-faint">{entry.division}</p>
        <h2 className="mt-1.5 text-[15px] font-semibold leading-snug tracking-tight text-strong">
          {entry.title}
        </h2>
        <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-[10px] text-faint">
          <span className="rounded-md border border-line px-1.5 py-0.5">v{entry.version}</span>
          <span className="rounded-md border border-line px-1.5 py-0.5">{entry.license}</span>
          <span className="rounded-md border border-line px-1.5 py-0.5">{entry.status}</span>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-faint">
          <UserRound size={12} className="shrink-0" />
          {entry.lead ? (
            <a
              href={`https://github.com/${entry.lead}`}
              target="_blank"
              rel="noreferrer noopener"
              className="truncate text-muted transition-colors hover:text-strong"
            >
              @{entry.lead}
            </a>
          ) : (
            'lead not declared'
          )}
        </p>
      </div>

      <nav aria-label="Document outline" className="shrink-0">
        <p className="mb-2 px-2 font-mono text-[9px] uppercase tracking-[0.18em] text-faint">On this page</p>

        {!document ? (
          <div className="space-y-2 px-2" aria-busy="true">
            {[0, 1, 2, 3, 4, 5].map((line) => (
              <div
                key={line}
                className="h-3 animate-pulse rounded bg-surface"
                style={{ width: `${88 - line * 7}%` }}
              />
            ))}
          </div>
        ) : (
          <ul className="border-l border-line">
            {document.chapters.map((chapter) => (
              <li key={chapter.id} className="relative">
                <RailLink
                  href={repositoryHref(entry.division_id, entry.name, `chapter-${chapter.id}`)}
                  active={active === `chapter-${chapter.id}`}
                  className="py-1.5 text-[12px] font-medium"
                >
                  {chapter.title}
                </RailLink>
                <ul>
                  {chapter.sections.map((section) => (
                    <li key={section.id}>
                      <RailLink
                        href={repositoryHref(entry.division_id, entry.name, `section-${section.id}`)}
                        active={active === `section-${section.id}`}
                        className="py-1 pl-5 text-[11.5px]"
                      >
                        {section.title}
                      </RailLink>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
            <li>
              <RailLink
                href={repositoryHref(entry.division_id, entry.name, 'credits')}
                active={active === 'credits'}
                className="py-1.5 text-[12px] font-medium"
              >
                Ownership and credits
              </RailLink>
            </li>
          </ul>
        )}
      </nav>

      <a
        href={entry.github_url}
        target="_blank"
        rel="noreferrer noopener"
        className="group inline-flex shrink-0 items-center gap-1.5 px-2 font-mono text-[10px] uppercase tracking-[0.18em] text-faint transition-colors hover:text-strong"
      >
        Repository
        <ArrowUpRight
          size={12}
          className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
        />
      </a>
    </aside>
  );
}

interface RailLinkProps {
  href: string;
  active: boolean;
  className?: string;
  children: ReactNode;
}

function RailLink({ href, active, className, children }: RailLinkProps) {
  return (
    <a
      href={href}
      aria-current={active ? 'location' : undefined}
      className={cn(
        '-ml-px block truncate border-l px-3 transition-all duration-200',
        active
          ? 'border-strong text-strong'
          : 'border-transparent text-faint hover:border-line-strong hover:pl-3.5 hover:text-body',
        className,
      )}
    >
      {children}
    </a>
  );
}
