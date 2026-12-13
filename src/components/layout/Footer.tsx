/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { ArrowUpRight } from 'lucide-react';
import type { Theme } from '../../hooks/useTheme';
import { LEGAL_UI_COPY } from '../../legal/legalData';
import { Brand, devSeal } from './Brand';

interface FooterProps {
  theme: Theme;
  onNavigate: (path: string) => void;
  onManageCookies: () => void;
}

export function Footer({ theme, onNavigate, onManageCookies }: FooterProps) {
  const legal = LEGAL_UI_COPY.footer;

  return (
    <footer className="mt-24 border-t border-line print:hidden">
      <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.3fr_1fr_1fr]">
        <div className="space-y-4">
          <Brand theme={theme} />
          <p className="max-w-xs text-[13px] leading-relaxed text-faint">
            Public technical documentation of ALRI GROUP divisions, published from the source
            repositories.
          </p>
        </div>

        <div className="space-y-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-faint">Produced by</p>
          <div className="flex items-center gap-3">
            <img
              src={devSeal(theme)}
              alt="ALRI Development seal"
              className="h-14 w-14 shrink-0 object-contain"
              loading="lazy"
              decoding="async"
            />
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-body">ALRI Development</p>
              <p className="text-[12px] text-faint">Software &amp; Systems Division</p>
            </div>
          </div>
          <a
            href="https://alri.dev"
            target="_blank"
            rel="noreferrer noopener"
            className="group inline-flex items-center gap-1.5 text-[12px] text-faint transition-colors hover:text-strong"
          >
            alri.dev
            <ArrowUpRight
              size={12}
              className="transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            />
          </a>
        </div>

        <div className="space-y-3">
          <p className="font-mono text-[9px] uppercase tracking-[0.2em] text-faint">Site</p>
          <a
            href="https://opendocs.alrigroup.com"
            className="block text-[13px] text-body transition-colors hover:text-strong"
          >
            opendocs.alrigroup.com
          </a>
          <p className="text-[12px] leading-relaxed text-faint">
            OpenDocs publishes documentation from public ALRI GROUP repositories.
          </p>
        </div>
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-5 font-mono text-[10px] text-faint sm:px-6">
          <p>© 2026 ALRI GROUP and its affiliates.</p>
          <div className="alri-footer-legal">
            <button type="button" className="alri-footer-legal-btn" onClick={() => onNavigate('/legal/terms')}>
              {legal.terms}
            </button>
            <button type="button" className="alri-footer-legal-btn" onClick={() => onNavigate('/legal/privacy')}>
              {legal.privacy}
            </button>
            <button type="button" className="alri-footer-legal-btn" onClick={() => onNavigate('/legal/cookies')}>
              {legal.cookies}
            </button>
            <button type="button" className="alri-footer-legal-btn" onClick={onManageCookies}>
              {legal.manage}
            </button>
          </div>
          <p>
            Open source under the{' '}
            <a href="/LICENSE.txt" className="underline decoration-line-strong underline-offset-2 transition-colors hover:text-strong">
              ARGLP (ALRI GROUP LICENSE PERMISSIVE)
            </a>
            .
          </p>
        </div>
      </div>
    </footer>
  );
}
