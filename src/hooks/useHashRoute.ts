/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { useEffect, useState } from 'react';

export type Route =
  | { kind: 'home' }
  | { kind: 'repository'; divisionId: string; repositoryName: string; anchor?: string };

/**
 * `#/docs/<division>/<repository>[/<anchor>]`
 *
 * The anchor is part of the route on purpose. A plain `#chapter-x` hash used to replace the
 * route, so clicking "Overview" in the table of contents silently navigated home.
 */
const ROUTE_PATTERN =
  /^#\/docs\/(?<division>[a-z0-9-]+)\/(?<repository>[A-Za-z0-9._-]+)(?:\/(?<anchor>[A-Za-z0-9._:-]+))?$/;

export function parseRoute(hash: string): Route {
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

export function useHashRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.hash));

  useEffect(() => {
    const onChange = (): void => setRoute(parseRoute(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  return route;
}
