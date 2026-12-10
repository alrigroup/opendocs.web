/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { useEffect, useState } from 'react';

export type Route = { kind: 'home' } | { kind: 'repository'; divisionId: string; repositoryName: string };

const ROUTE_PATTERN = /^#\/docs\/(?<division>[a-z0-9-]+)\/(?<repository>[A-Za-z0-9._-]+)$/;

export function parseRoute(hash: string): Route {
  const match = ROUTE_PATTERN.exec(hash);
  if (!match?.groups) return { kind: 'home' };
  return {
    kind: 'repository',
    divisionId: match.groups.division,
    repositoryName: match.groups.repository,
  };
}

export function repositoryHref(divisionId: string, repositoryName: string): string {
  return `#/docs/${divisionId}/${repositoryName}`;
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
