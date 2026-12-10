/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { repositoryHref } from '../../hooks/useHashRoute';
import type { ArodDocument, IndexPayload, IndexRepository } from '../../types/arod';

interface SearchModalProps {
  open: boolean;
  index: IndexPayload | null;
  activeDocument?: ArodDocument;
  activeEntry?: IndexRepository;
  onClose: () => void;
  onNavigate: () => void;
}

interface Result {
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export function SearchModal({
  open,
  index,
  activeDocument,
  activeEntry,
  onClose,
  onNavigate,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const results = useMemo<Result[]>(() => {
    if (!open) return [];
    const needle = query.trim().toLowerCase();
    const repositories: Result[] =
      index?.divisions.flatMap((division) =>
        division.repositories.map((repository) => ({
          id: `repo-${repository.full_name}`,
          title: repository.name,
          subtitle: `${division.name} · v${repository.version}`,
          href: repositoryHref(division.id, repository.name),
        })),
      ) ?? [];

    const sections: Result[] =
      activeDocument && activeEntry
        ? activeDocument.chapters.flatMap((chapter) =>
            chapter.sections.map((section) => ({
              id: `section-${chapter.id}-${section.id}`,
              title: section.title,
              subtitle: `${activeDocument.metadata.repository} · ${chapter.title}`,
              href: repositoryHref(activeEntry.division_id, activeEntry.name, `section-${section.id}`),
            })),
          )
        : [];

    const all = [...repositories, ...sections];
    if (needle.length === 0) return all.slice(0, 8);
    return all
      .filter(
        (result) =>
          result.title.toLowerCase().includes(needle) || result.subtitle.toLowerCase().includes(needle),
      )
      .slice(0, 12);
  }, [open, query, index, activeDocument, activeEntry]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex animate-fade items-start justify-center bg-black/60 px-4 pt-24 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Search documentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl animate-rise overflow-hidden rounded-2xl border border-line bg-elevated/95 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
          <Search size={16} className="text-faint" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search repositories, chapters and sections…"
            className="h-8 w-full bg-transparent text-sm text-strong placeholder:text-faint focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded p-1 text-faint transition-colors hover:text-strong"
          >
            <X size={16} />
          </button>
        </div>

        <ul className="max-h-80 overflow-y-auto p-2">
          {results.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-faint">No matches found.</li>
          )}
          {results.map((result) => (
            <li key={result.id}>
              <a
                href={result.href}
                onClick={() => {
                  onNavigate();
                  onClose();
                }}
                className="block rounded-lg px-3 py-2 transition-colors hover:bg-surface"
              >
                <p className="text-sm text-strong">{result.title}</p>
                <p className="text-[11px] text-faint">{result.subtitle}</p>
              </a>
            </li>
          ))}
        </ul>

        <p className="border-t border-line px-3 py-2 font-mono text-[10px] text-faint">
          ESC to close · searches the indexed documentation
        </p>
      </div>
    </div>
  );
}
