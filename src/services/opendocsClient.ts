/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import type { ArodDocument, IndexDivision, IndexPayload, IndexRepository, IntegrityFailure } from '../types/arod';
import { ArodParseError, parseArodDocument } from '../utils/arod';
import { constantTimeHexEqual, isWebCryptoAvailable, sha256Hex } from '../utils/crypto';

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const INDEX_ENDPOINT = '/arapi/opendocs/index.json';
const DOC_ENDPOINT = /^\/arapi\/opendocs\/docs\/[a-z0-9-]{1,64}\/[A-Za-z0-9._-]{1,128}$/;
const SHA256 = /^[a-f0-9]{64}$/;

export class IntegrityError extends Error {
  constructor(
    public readonly failure: IntegrityFailure,
    message: string,
  ) {
    super(message);
    this.name = 'IntegrityError';
  }
}

/** Fetches the worker index and keeps only structurally valid entries. */
export async function fetchIndex(signal?: AbortSignal): Promise<IndexPayload> {
  let response: Response;
  try {
    response = await fetch(INDEX_ENDPOINT, {
      signal,
      cache: 'no-store',
      credentials: 'omit',
      headers: { Accept: 'application/json' },
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new IntegrityError('network', 'Unable to reach the OpenDocs index.');
  }

  if (!response.ok) {
    throw new IntegrityError('http', `Index request failed with HTTP ${response.status}.`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new IntegrityError('invalid_json', 'Index payload is not valid JSON.');
  }

  return normalizeIndex(payload);
}

/**
 * Downloads a document from the worker (same origin, no third-party request) and verifies that
 * its SHA-256 still matches the digest published in the index before parsing. The worker serves
 * the manifest byte-for-byte as GitHub delivered it, so the hash is comparable.
 */
export async function fetchDocument(
  entry: IndexRepository,
  signal?: AbortSignal,
): Promise<{ document: ArodDocument; sha256: string; raw: Uint8Array }> {
  if (!DOC_ENDPOINT.test(entry.doc_endpoint)) {
    throw new IntegrityError('unsafe_url', 'Index entry carries an unsafe document endpoint.');
  }
  if (!SHA256.test(entry.sha256)) {
    throw new IntegrityError('invalid_schema', 'Index entry carries an invalid SHA-256 digest.');
  }

  let response: Response;
  try {
    response = await fetch(entry.doc_endpoint, {
      signal,
      cache: 'no-store',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      headers: { Accept: 'application/json' },
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new IntegrityError('network', 'Unable to reach the documentation service.');
  }

  if (!response.ok) {
    throw new IntegrityError(
      response.status === 404 ? 'not_found' : 'http',
      response.status === 404
        ? 'The document is not available in the current index.'
        : `Document request failed with HTTP ${response.status}.`,
    );
  }

  const declared = response.headers.get('content-length');
  if (declared && Number.parseInt(declared, 10) > MAX_DOCUMENT_BYTES) {
    throw new IntegrityError('too_large', 'Document exceeds the 5 MiB limit.');
  }

  const buffer = await response.arrayBuffer();
  if (buffer.byteLength > MAX_DOCUMENT_BYTES) {
    throw new IntegrityError('too_large', 'Document exceeds the 5 MiB limit.');
  }

  if (!isWebCryptoAvailable()) {
    throw new IntegrityError(
      'crypto_unavailable',
      'The browser does not expose Web Crypto in this context, so the digest cannot be verified.',
    );
  }

  const digest = await sha256Hex(buffer);
  if (!constantTimeHexEqual(digest, entry.sha256)) {
    throw new IntegrityError(
      'hash_mismatch',
      `Integrity check failed: expected ${entry.sha256.slice(0, 12)}…, received ${digest.slice(0, 12)}….`,
    );
  }

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new IntegrityError('invalid_json', 'Document is not valid UTF-8.');
  }

  try {
    return { document: parseArodDocument(text), sha256: digest, raw: new Uint8Array(buffer) };
  } catch (error) {
    if (error instanceof ArodParseError) {
      throw new IntegrityError(error.kind, error.message);
    }
    throw new IntegrityError('invalid_schema', 'Document failed schema validation.');
  }
}

export function normalizeIndex(value: unknown): IndexPayload {
  if (!isRecord(value) || value.schema_version !== '1.0.0' || !Array.isArray(value.divisions)) {
    throw new IntegrityError('invalid_schema', 'Index payload does not match schema 1.0.0.');
  }

  const divisions: IndexDivision[] = [];
  for (const division of value.divisions) {
    if (!isRecord(division)) continue;
    const id = asString(division.id);
    const name = asString(division.name);
    if (!id || !name || !/^[a-z0-9-]{1,64}$/.test(id) || !Array.isArray(division.repositories)) continue;

    const repositories: IndexRepository[] = [];
    for (const repository of division.repositories) {
      const entry = normalizeRepository(repository, id, name);
      if (entry) repositories.push(entry);
    }
    if (repositories.length > 0) divisions.push({ id, name, repositories });
  }

  return {
    schema_version: '1.0.0',
    generated_at: asString(value.generated_at) ?? new Date(0).toISOString(),
    sync_interval_seconds: typeof value.sync_interval_seconds === 'number' ? value.sync_interval_seconds : 0,
    divisions,
  };
}

function normalizeRepository(value: unknown, divisionId: string, divisionName: string): IndexRepository | null {
  if (!isRecord(value)) return null;
  const sha256 = asString(value.sha256)?.toLowerCase();
  const docEndpoint = asString(value.doc_endpoint);
  const fullName = asString(value.full_name);
  const name = asString(value.name);

  if (!sha256 || !SHA256.test(sha256)) return null;
  if (!docEndpoint || !DOC_ENDPOINT.test(docEndpoint)) return null;
  if (!fullName || !name) return null;
  if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(fullName)) return null;
  if (docEndpoint !== `/arapi/opendocs/docs/${divisionId}/${name}`) return null;

  const githubUrl = asString(value.github_url);
  if (!githubUrl || !/^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(githubUrl)) return null;

  return {
    name,
    full_name: fullName,
    title: asString(value.title) ?? name,
    division: asString(value.division) ?? divisionName,
    division_id: asString(value.division_id) ?? divisionId,
    team: asString(value.team) ?? 'Unassigned',
    version: asString(value.version) ?? '0.0.0',
    license: asString(value.license) ?? 'ARGLP',
    status: asString(value.status) ?? 'stable',
    ...(asString(value.description) ? { description: asString(value.description)! } : {}),
    github_url: githubUrl,
    doc_endpoint: docEndpoint,
    sha256,
    ref: asString(value.ref) ?? 'main',
    updated_at: asString(value.updated_at) ?? new Date(0).toISOString(),
    lead: normalizeHandle(value.lead),
    ownership_sha256: normalizeDigest(value.ownership_sha256),
    docs_updated_at: normalizeInstant(value.docs_updated_at),
  };
}

function normalizeHandle(value: unknown): string | null {
  const handle = asString(value)?.replace(/^@+/, '');
  return handle && /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(handle) ? handle : null;
}

function normalizeDigest(value: unknown): string | null {
  const digest = asString(value)?.toLowerCase();
  return digest && SHA256.test(digest) ? digest : null;
}

function normalizeInstant(value: unknown): string | null {
  const instant = asString(value);
  return instant && !Number.isNaN(Date.parse(instant)) ? new Date(instant).toISOString() : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
