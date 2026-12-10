/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { Github, Menu, Moon, Search, ShieldCheck, Sun } from 'lucide-react';
import { cn } from '../../utils/cn';
import type { Theme } from '../../hooks/useTheme';

interface CapsuleNavbarProps {
  theme: Theme;
  synced: boolean;
  onToggleTheme: () => void;
  onToggleSidebar: () => void;
  onOpenSearch: () => void;
}

export function CapsuleNavbar({
  theme,
  synced,
  onToggleTheme,
  onToggleSidebar,
  onOpenSearch,
}: CapsuleNavbarProps) {
  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
      <div className="glass-panel mx-auto flex h-14 w-full max-w-7xl items-center gap-3 rounded-2xl px-3 sm:px-4">
        <button
          type="button"
          onClick={onToggleSidebar}
          aria-label="Toggle navigation"
          className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100"
        >
          <Menu size={18} />
        </button>

        <a href="#/" className="flex items-center gap-2.5">
          <img
            src={
              theme === 'dark'
                ? 'https://cdn.alrigroup.com/alrigroup_full-h-white.png'
                : 'https://cdn.alrigroup.com/alrigroup_full-h-black.png'
            }
            alt="ALRI GROUP"
            className="h-6 w-auto"
            loading="eager"
          />
          <span className="hidden rounded-md border border-white/10 px-1.5 py-0.5 font-mono text-[10px] tracking-[0.18em] text-zinc-400 sm:inline">
            OPENDOCS
          </span>
        </a>

        <button
          type="button"
          onClick={onOpenSearch}
          className="ml-auto hidden h-9 w-64 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-left text-sm text-zinc-500 transition-colors hover:border-white/20 hover:text-zinc-300 md:flex"
        >
          <Search size={15} />
          <span>Search documentation…</span>
          <kbd className="ml-auto rounded border border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
            ⌘K
          </kbd>
        </button>

        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search documentation"
          className="ml-auto rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100 md:hidden"
        >
          <Search size={18} />
        </button>

        <span
          className={cn(
            'hidden items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] tracking-wide sm:flex',
            synced
              ? 'border-emerald-500/25 bg-emerald-500/5 text-emerald-400'
              : 'border-amber-500/25 bg-amber-500/5 text-amber-400',
          )}
          title={synced ? 'Index synced and manifests verified' : 'Waiting for the synchronization worker'}
        >
          <ShieldCheck size={12} />
          {synced ? 'SYNCED' : 'SYNCING'}
        </span>

        <button
          type="button"
          onClick={onToggleTheme}
          aria-label="Toggle color theme"
          className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100"
        >
          {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
        </button>

        <a
          href="https://github.com/alrigroup"
          target="_blank"
          rel="noreferrer noopener"
          aria-label="ALRI GROUP on GitHub"
          className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100"
        >
          <Github size={17} />
        </a>
      </div>
    </header>
  );
}
