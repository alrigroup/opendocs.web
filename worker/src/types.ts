/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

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
  /** GitHub handle of the accountable lead declared in alri-responsibility.arord. */
  lead?: string;
}

export interface ArodDocument {
  schema_version: string;
  metadata: ArodMetadata;
  executive_summary: string;
  chapters: Array<{ id: string; order: number; title: string; sections: unknown[] }>;
  /** Deterministic provenance; `ownership.sha256` proves a record was consumed. */
  source?: {
    docs_ref?: string;
    docs_updated_at?: string;
    ownership?: { path: string; sha256: string };
  };
}

export interface IndexedRepository {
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
  /** Same-origin endpoint that serves the pre-processed manifest. */
  doc_endpoint: string;
  sha256: string;
  ref: string;
  updated_at: string;
  /** Accountable lead, or null when the manifest carried only a legacy header. */
  lead: string | null;
  /** Digest of the ownership record the manifest was compiled from. */
  ownership_sha256: string | null;
  /** Last documentation change, ISO-8601 UTC. */
  docs_updated_at: string | null;
}

/** A validated manifest kept exactly as GitHub served it, so its digest is verifiable. */
export interface CachedDocument {
  division_id: string;
  name: string;
  sha256: string;
  json: string;
  size: number;
  fetched_at: string;
}

export interface IndexDivision {
  id: string;
  name: string;
  repositories: IndexedRepository[];
}

export interface IndexPayload {
  schema_version: '1.0.0';
  generated_at: string;
  sync_interval_seconds: number;
  divisions: IndexDivision[];
}

export interface DivisionRecord {
  id: string;
  name: string;
  kind: string;
  description: string;
}

export interface DivisionRegistry {
  schema_version: string;
  divisions: DivisionRecord[];
}
