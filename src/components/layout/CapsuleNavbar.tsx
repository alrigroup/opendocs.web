/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { ChevronRight, Menu, Moon, Search, Sun } from 'lucide-react';
import type { Theme } from '../../hooks/useTheme';
import { cn } from '../../utils/cn';
import { Brand } from './Brand';

interface CapsuleNavbarProps {
  theme: Theme;
  synced: boolean;
  scrolled: boolean;
  sidebarOpen: boolean;
  divisionName: string | null;
  repositoryTitle: string | null;
  onToggleTheme: () => void;
  onToggleSidebar: () => void;
  onOpenSearch: () => void;
}

export function CapsuleNavbar({
  theme,
  synced,
  scrolled,
  sidebarOpen,
  divisionName,
  repositoryTitle,
  onToggleTheme,
  onToggleSidebar,
  onOpenSearch,
}: CapsuleNavbarProps) {
  const inDocument = Boolean(divisionName && repositoryTitle);

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 print:hidden sm:px-6">
      <div
        className={cn(
          'glass-panel mx-auto flex w-full max-w-7xl items-center gap-2 rounded-2xl px-2.5 sm:gap-3 sm:px-5',
          scrolled ? 'h-16 sm:h-14' : 'h-16',
        )}
      >
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Open documentation navigation"
          aria-expanded={sidebarOpen}
          aria-controls="mobile-documentation-nav"
          className="rounded-xl p-2 text-muted transition-all duration-200 hover:bg-surface hover:text-strong active:scale-95 lg:hidden"
        >
          <Menu size={18} />
        </button>

        <Brand theme={theme} compact={scrolled} />

        <span aria-hidden="true" className="hidden h-5 w-px bg-line lg:block" />

        <div className="hidden min-w-0 items-center gap-1.5 font-mono text-[11px] lg:flex">
          {inDocument ? (
            <>
              <span className="truncate text-faint">{divisionName}</span>
              <ChevronRight size={12} className="shrink-0 text-faint/70" />
              <span className="max-w-[22ch] truncate text-body">{repositoryTitle}</span>
            </>
          ) : (
            <span className="text-faint">Public documentation</span>
          )}
        </div>

        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={onOpenSearch}
            className="group hidden h-9 w-72 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-left text-[13px] text-faint transition-all duration-200 hover:border-line-strong hover:text-body xl:flex"
          >
            <Search size={15} className="shrink-0 transition-transform duration-300 group-hover:scale-110" />
            <span className="truncate whitespace-nowrap">Search documentation…</span>
            <kbd className="ml-auto rounded border border-line px-1.5 py-0.5 font-mono text-[10px] text-faint">
              ⌘K
            </kbd>
          </button>

          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search documentation"
            className="rounded-xl p-2 text-muted transition-all duration-200 hover:bg-surface hover:text-strong active:scale-95 xl:hidden"
          >
            <Search size={18} />
          </button>

          <span
            aria-label={synced ? 'Documentation index is up to date' : 'Waiting for the documentation index'}
            title={synced ? 'Documentation index is up to date' : 'Waiting for the documentation index'}
            className="mx-1 hidden h-1.5 w-1.5 rounded-full sm:block"
          >
            <span
              className={cn(
                'block h-1.5 w-1.5 rounded-full',
                synced ? 'bg-emerald-500' : 'bg-amber-500',
                synced ? 'shadow-[0_0_0_3px_rgba(16,185,129,0.12)]' : 'shadow-[0_0_0_3px_rgba(245,158,11,0.12)]',
              )}
            />
          </span>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="group rounded-xl p-2 text-muted transition-all duration-200 hover:bg-surface hover:text-strong active:scale-95"
          >
            <span key={theme} className="animate-pop block">
              {theme === 'dark' ? (
                <Sun size={17} className="transition-transform duration-500 group-hover:rotate-45" />
              ) : (
                <Moon size={17} className="transition-transform duration-500 group-hover:-rotate-12" />
              )}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
