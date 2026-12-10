/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import type { ArodDocument, DivisionRecord, DivisionRegistry } from './types.js';

export interface ValidationSuccess {
  ok: true;
  document: ArodDocument;
  division: DivisionRecord;
}

export interface ValidationFailure {
  ok: false;
  issues: string[];
}

/** Validates a manifest against the vendored JSON Schema and the canonical division registry. */
export class ManifestValidator {
  private readonly validateFn: ValidateFunction;
  private readonly registry: DivisionRegistry;

  constructor(schemaDir: string) {
    const schema = JSON.parse(readFileSync(join(schemaDir, 'arod.schema.json'), 'utf8'));
    this.registry = JSON.parse(readFileSync(join(schemaDir, 'divisions.json'), 'utf8')) as DivisionRegistry;

    const ajv = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: false });
    this.validateFn = ajv.compile(schema);
  }

  validate(value: unknown): ValidationSuccess | ValidationFailure {
    if (!this.validateFn(value)) {
      const issues = (this.validateFn.errors ?? []).map(
        (error) => `${error.instancePath || '$'} ${error.message ?? 'is invalid'}`,
      );
      return { ok: false, issues: issues.slice(0, 20) };
    }

    const document = value as ArodDocument;
    const division = this.resolveDivision(document.metadata.division);
    if (!division) {
      return { ok: false, issues: [`$.metadata.division "${document.metadata.division}" is not canonical`] };
    }

    return { ok: true, document, division };
  }

  resolveDivision(name: string): DivisionRecord | null {
    const exact = this.registry.divisions.find((division) => division.name === name);
    if (exact) return exact;

    const folded = name.trim().toLowerCase();
    const matches = this.registry.divisions.filter((division) => division.name.toLowerCase() === folded);
    return matches.length === 1 ? matches[0] : null;
  }

  divisions(): DivisionRecord[] {
    return [...this.registry.divisions];
  }
}
