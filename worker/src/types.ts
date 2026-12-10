/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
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
}

export interface ArodDocument {
  schema_version: string;
  metadata: ArodMetadata;
  executive_summary: string;
  chapters: Array<{ id: string; order: number; title: string; sections: unknown[] }>;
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
