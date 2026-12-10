/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { repositoryHref } from '../../hooks/useHashRoute';
import type { ArodDocument, IndexPayload } from '../../types/arod';

interface SearchModalProps {
  open: boolean;
  index: IndexPayload | null;
  activeDocument?: ArodDocument;
  onClose: () => void;
  onNavigate: () => void;
}

interface Result {
  id: string;
  title: string;
  subtitle: string;
  href: string;
}

export function SearchModal({ open, index, activeDocument, onClose, onNavigate }: SearchModalProps) {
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
      activeDocument?.chapters.flatMap((chapter) =>
        chapter.sections.map((section) => ({
          id: `section-${chapter.id}-${section.id}`,
          title: section.title,
          subtitle: `${activeDocument.metadata.repository} · ${chapter.title}`,
          href: `#section-${section.id}`,
        })),
      ) ?? [];

    const all = [...repositories, ...sections];
    if (needle.length === 0) return all.slice(0, 8);
    return all
      .filter(
        (result) =>
          result.title.toLowerCase().includes(needle) || result.subtitle.toLowerCase().includes(needle),
      )
      .slice(0, 12);
  }, [open, query, index, activeDocument]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 px-4 pt-24 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Search documentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="glass-panel w-full max-w-xl overflow-hidden rounded-2xl">
        <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2.5">
          <Search size={16} className="text-zinc-500" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search repositories, chapters and sections…"
            className="h-8 w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded p-1 text-zinc-500 transition-colors hover:text-zinc-200"
          >
            <X size={16} />
          </button>
        </div>

        <ul className="max-h-80 overflow-y-auto p-2">
          {results.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-zinc-500">No matches found.</li>
          )}
          {results.map((result) => (
            <li key={result.id}>
              <a
                href={result.href}
                onClick={() => {
                  onNavigate();
                  onClose();
                }}
                className="block rounded-lg px-3 py-2 transition-colors hover:bg-white/5"
              >
                <p className="text-sm text-zinc-200">{result.title}</p>
                <p className="text-[11px] text-zinc-500">{result.subtitle}</p>
              </a>
            </li>
          ))}
        </ul>

        <p className="border-t border-white/10 px-3 py-2 font-mono text-[10px] text-zinc-600">
          ESC to close · searches only data already verified in memory
        </p>
      </div>
    </div>
  );
}
