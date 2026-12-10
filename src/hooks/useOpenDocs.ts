/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchIndex, fetchVerifiedDocument, IntegrityError } from '../services/opendocsClient';
import type { DocumentState, IndexPayload, IndexRepository } from '../types/arod';

export interface IndexState {
  status: 'loading' | 'ready' | 'error';
  payload?: IndexPayload;
  detail?: string;
}

export interface OpenDocsModel {
  index: IndexState;
  entry: IndexRepository | null;
  document: DocumentState;
  reloadIndex: () => void;
  retryDocument: () => void;
}

/** Loads the worker index, resolves the requested repository and verifies its manifest. */
export function useOpenDocs(divisionId: string | null, repositoryName: string | null): OpenDocsModel {
  const [index, setIndex] = useState<IndexState>({ status: 'loading' });
  const [document, setDocument] = useState<DocumentState>({ status: 'idle' });
  const [indexAttempt, setIndexAttempt] = useState(0);
  const [documentAttempt, setDocumentAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setIndex({ status: 'loading' });

    fetchIndex(controller.signal)
      .then((payload) => setIndex({ status: 'ready', payload }))
      .catch((error: unknown) => {
        if ((error as Error).name === 'AbortError') return;
        setIndex({
          status: 'error',
          detail: error instanceof Error ? error.message : 'Unknown index error.',
        });
      });

    return () => controller.abort();
  }, [indexAttempt]);

  const entry = useMemo<IndexRepository | null>(() => {
    if (!divisionId || !repositoryName || !index.payload) return null;
    const division = index.payload.divisions.find((candidate) => candidate.id === divisionId);
    return division?.repositories.find((candidate) => candidate.name === repositoryName) ?? null;
  }, [divisionId, repositoryName, index.payload]);

  useEffect(() => {
    if (!entry) {
      setDocument({ status: 'idle' });
      return;
    }

    const controller = new AbortController();
    setDocument({ status: 'loading' });

    fetchVerifiedDocument(entry, controller.signal)
      .then(({ document: verified, sha256 }) =>
        setDocument({ status: 'verified', document: verified, sha256 }),
      )
      .catch((error: unknown) => {
        if ((error as Error).name === 'AbortError') return;
        setDocument({
          status: 'failed',
          failure: error instanceof IntegrityError ? error.failure : 'network',
          detail: error instanceof Error ? error.message : 'Unknown integrity error.',
        });
      });

    return () => controller.abort();
  }, [entry, documentAttempt]);

  const reloadIndex = useCallback(() => setIndexAttempt((attempt) => attempt + 1), []);
  const retryDocument = useCallback(() => setDocumentAttempt((attempt) => attempt + 1), []);

  return { index, entry, document, reloadIndex, retryDocument };
}
