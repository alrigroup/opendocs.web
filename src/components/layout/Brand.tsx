/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import type { Theme } from '../../hooks/useTheme';
import { cn } from '../../utils/cn';

interface BrandProps {
  theme: Theme;
  compact?: boolean;
}

export function brandLogo(theme: Theme): string {
  return theme === 'dark'
    ? 'https://cdn.alrigroup.com/alrigroup_full-h-white.png'
    : 'https://cdn.alrigroup.com/alrigroup_full-h-black.png';
}

export function devSeal(theme: Theme): string {
  return theme === 'dark'
    ? 'https://cdn.alrigroup.com/alridev_short-v-white.png'
    : 'https://cdn.alrigroup.com/alridev_short-v-black.png';
}

/** ALRI GROUP lockup: official wordmark, hairline divider and the product name. */
export function Brand({ theme, compact = false }: BrandProps) {
  return (
    <a
      href="#/"
      aria-label="ALRI GROUP OpenDocs — home"
      className="group flex min-w-0 items-center gap-2.5 sm:gap-3"
    >
      <img
        src={brandLogo(theme)}
        alt="ALRI GROUP"
        className={cn(
          'w-auto shrink-0 transition-transform duration-500 ease-out group-hover:scale-[1.04]',
          compact ? 'h-6' : 'h-7 sm:h-9',
        )}
        loading="eager"
        decoding="async"
      />
      <span
        aria-hidden="true"
        className="hidden h-5 w-px shrink-0 bg-line-strong transition-colors group-hover:bg-muted sm:block"
      />
      <span className="flex min-w-0 flex-col leading-none">
        <span className="font-heading text-[10px] font-semibold uppercase tracking-[0.2em] text-strong sm:text-[12px] sm:tracking-[0.22em]">
          OpenDocs
        </span>
        <span className="mt-1 hidden font-mono text-[9px] uppercase tracking-[0.16em] text-faint sm:block">
          Documentation
        </span>
      </span>
    </a>
  );
}
