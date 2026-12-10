/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { ChevronDown, ChevronRight, FileText, Layers } from 'lucide-react';
import { useEffect, useState } from 'react';
import { repositoryHref } from '../../hooks/useHashRoute';
import type { ArodDocument, IndexDivision, IndexRepository } from '../../types/arod';
import { cn } from '../../utils/cn';

interface DivisionSidebarProps {
  divisions: IndexDivision[];
  activeDivisionId: string | null;
  activeRepositoryName: string | null;
  activeDocument?: ArodDocument;
  onNavigate: () => void;
}

export function DivisionSidebar({
  divisions,
  activeDivisionId,
  activeRepositoryName,
  activeDocument,
  onNavigate,
}: DivisionSidebarProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!activeDivisionId) return;
    setExpanded((current) => ({ ...current, [activeDivisionId]: true }));
  }, [activeDivisionId]);

  if (divisions.length === 0) {
    return (
      <p className="px-3 py-6 text-sm text-zinc-500">
        No repositories are indexed yet. The synchronization worker refreshes every 60 seconds.
      </p>
    );
  }

  return (
    <nav aria-label="Documentation navigation" className="space-y-1">
      {divisions.map((division) => {
        const isOpen = expanded[division.id] ?? division.id === activeDivisionId;
        return (
          <div key={division.id}>
            <button
              type="button"
              onClick={() => setExpanded((current) => ({ ...current, [division.id]: !isOpen }))}
              aria-expanded={isOpen}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-[13px] font-medium text-zinc-300 transition-colors hover:bg-white/5"
            >
              {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
              <Layers size={14} className="text-zinc-500" />
              <span className="truncate">{division.name}</span>
              <span className="ml-auto font-mono text-[10px] text-zinc-600">
                {division.repositories.length}
              </span>
            </button>

            {isOpen && (
              <ul className="mb-2 ml-3 space-y-0.5 border-l border-white/5 pl-2">
                {division.repositories.map((repository) => (
                  <SidebarRepository
                    key={repository.full_name}
                    divisionId={division.id}
                    repository={repository}
                    active={repository.name === activeRepositoryName && division.id === activeDivisionId}
                    document={repository.name === activeRepositoryName ? activeDocument : undefined}
                    onNavigate={onNavigate}
                  />
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

interface SidebarRepositoryProps {
  divisionId: string;
  repository: IndexRepository;
  active: boolean;
  document?: ArodDocument;
  onNavigate: () => void;
}

function SidebarRepository({ divisionId, repository, active, document, onNavigate }: SidebarRepositoryProps) {
  return (
    <li>
      <a
        href={repositoryHref(divisionId, repository.name)}
        onClick={onNavigate}
        className={cn(
          'flex items-center gap-2 rounded-md px-2 py-1.5 text-[13px] transition-colors',
          active
            ? 'bg-white/[0.06] text-zinc-100'
            : 'text-zinc-400 hover:bg-white/5 hover:text-zinc-200',
        )}
      >
        <FileText size={13} className="shrink-0 text-zinc-600" />
        <span className="truncate">{repository.name}</span>
        <span className="ml-auto shrink-0 font-mono text-[10px] text-zinc-600">
          v{repository.version}
        </span>
      </a>

      {active && document && (
        <ul className="mt-1 space-y-0.5 border-l border-white/5 pl-3">
          {document.chapters.map((chapter) => (
            <li key={chapter.id}>
              <a
                href={`#chapter-${chapter.id}`}
                onClick={onNavigate}
                className="block truncate rounded px-2 py-1 text-[12px] text-zinc-500 transition-colors hover:text-zinc-200"
              >
                {chapter.title}
              </a>
              <ul className="space-y-0.5">
                {chapter.sections.map((section) => (
                  <li key={section.id}>
                    <a
                      href={`#section-${section.id}`}
                      onClick={onNavigate}
                      className="block truncate rounded px-2 py-0.5 pl-4 text-[11px] text-zinc-600 transition-colors hover:text-zinc-300"
                    >
                      {section.title}
                    </a>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
