/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { useEffect, useState } from 'react';
import type { LegalDocKey } from '../legal/legalData';

export type Route =
  | { kind: 'home' }
  | { kind: 'repository'; divisionId: string; repositoryName: string; anchor?: string }
  | { kind: 'legal'; docKey: LegalDocKey };

/**
 * `#/docs/<division>/<repository>[/<anchor>]`
 *
 * The anchor is part of the route on purpose. A plain `#chapter-x` hash used to replace the
 * route, so clicking "Overview" in the table of contents silently navigated home.
 */
const ROUTE_PATTERN =
  /^#\/docs\/(?<division>[a-z0-9-]+)\/(?<repository>[A-Za-z0-9._-]+)(?:\/(?<anchor>[A-Za-z0-9._:-]+))?$/;

const LEGAL_PATTERN = /^#?\/legal\/(?<doc>terms|privacy|cookies)\/?$/;

export function parseRoute(hash: string, pathname = ''): Route {
  const legalPathMatch = LEGAL_PATTERN.exec(pathname);
  if (legalPathMatch?.groups) {
    return { kind: 'legal', docKey: legalPathMatch.groups.doc as LegalDocKey };
  }
  const legalHashMatch = LEGAL_PATTERN.exec(hash);
  if (legalHashMatch?.groups) {
    return { kind: 'legal', docKey: legalHashMatch.groups.doc as LegalDocKey };
  }
  const match = ROUTE_PATTERN.exec(hash);
  if (!match?.groups) return { kind: 'home' };
  return {
    kind: 'repository',
    divisionId: match.groups.division,
    repositoryName: match.groups.repository,
    ...(match.groups.anchor ? { anchor: match.groups.anchor } : {}),
  };
}

export function repositoryHref(divisionId: string, repositoryName: string, anchor?: string): string {
  const base = `#/docs/${divisionId}/${repositoryName}`;
  return anchor ? `${base}/${anchor}` : base;
}

export function navigateTo(path: string): void {
  if (typeof window === 'undefined') return;
  if (window.location.pathname !== path || window.location.hash) {
    window.history.pushState({}, '', path);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() =>
    parseRoute(window.location.hash, window.location.pathname),
  );

  useEffect(() => {
    const onChange = (): void =>
      setRoute(parseRoute(window.location.hash, window.location.pathname));
    window.addEventListener('hashchange', onChange);
    window.addEventListener('popstate', onChange);
    return () => {
      window.removeEventListener('hashchange', onChange);
      window.removeEventListener('popstate', onChange);
    };
  }, []);

  return route;
}
