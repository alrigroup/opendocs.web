/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

export type CalloutVariant = 'note' | 'tip' | 'warning' | 'caution';

export type Block =
  | { type: 'heading'; level: number; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'code'; language: string; filename?: string; code: string }
  | { type: 'callout'; variant: CalloutVariant; title?: string; text: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'api_endpoint'; method: string; path: string; description?: string }
  | {
      type: 'source_ref';
      label: string;
      file: string;
      line_start?: number;
      line_end?: number;
      github_url: string;
    }
  | { type: 'image'; src: string; alt: string; caption?: string }
  | { type: 'divider' };

export interface Section {
  id: string;
  order: number;
  title: string;
  blocks: Block[];
}

export interface Chapter {
  id: string;
  order: number;
  title: string;
  category?: string;
  sections: Section[];
}

export interface ArodMetadata {
  repository: string;
  title: string;
  division: string;
  team: string;
  version: string;
  license: string;
  status: string;
  updated_at: string;
  tags: string[];
  description?: string;
  /** Accountable lead declared in the repository's alri-responsibility.arord. */
  lead?: string;
}

/** Deterministic provenance emitted by the compiler. */
export interface ArodSource {
  docs_ref?: string;
  docs_updated_at?: string;
  ownership?: { path: string; sha256: string };
}

export interface ArodDocument {
  schema_version: string;
  metadata: ArodMetadata;
  executive_summary: string;
  chapters: Chapter[];
  source?: ArodSource;
}

export interface IndexRepository {
  name: string;
  full_name: string;
  title: string;
  division: string;
  division_id: string;
  team: string;
  version: string;
  license: string;
  status: string;
  description?: string;
  github_url: string;
  /** Same-origin endpoint served by the worker, e.g. `/arapi/opendocs/docs/<division>/<repo>`. */
  doc_endpoint: string;
  sha256: string;
  ref: string;
  updated_at: string;
  /** Accountable lead, or null when the repository only carries a legacy header. */
  lead: string | null;
  /** Digest of the ownership record the manifest was compiled from. */
  ownership_sha256: string | null;
  /** Last documentation change, ISO-8601 UTC. */
  docs_updated_at: string | null;
}

export interface IndexDivision {
  id: string;
  name: string;
  repositories: IndexRepository[];
}

export interface IndexPayload {
  schema_version: string;
  generated_at: string;
  sync_interval_seconds: number;
  divisions: IndexDivision[];
}

export type IntegrityFailure =
  | 'network'
  | 'http'
  | 'not_found'
  | 'too_large'
  | 'hash_mismatch'
  | 'invalid_json'
  | 'invalid_schema'
  | 'unsafe_url'
  | 'crypto_unavailable';

export interface DocumentState {
  status: 'idle' | 'loading' | 'verified' | 'failed';
  document?: ArodDocument;
  sha256?: string;
  /** Exact bytes the digest was checked against, kept for byte-identical `.arod` export. */
  raw?: Uint8Array;
  failure?: IntegrityFailure;
  detail?: string;
}
