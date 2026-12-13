/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

import { LEGAL_VERSION } from './legalData';

const STORAGE_KEY = 'alri_consent_v1';

export interface ConsentCategories {
  essential: boolean;
  analytics: boolean;
  marketing: boolean;
}

export interface ConsentRecord {
  version: string;
  timestamp: string;
  categories: ConsentCategories;
}

export const DEFAULT_CATEGORIES: ConsentCategories = {
  essential: true,
  analytics: false,
  marketing: false,
};

export function getConsent(): ConsentRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ConsentRecord> | null;
    if (!parsed || parsed.version !== LEGAL_VERSION || !parsed.categories) {
      return null;
    }
    return {
      version: parsed.version,
      timestamp: typeof parsed.timestamp === 'string' ? parsed.timestamp : '',
      categories: {
        essential: true,
        analytics: Boolean(parsed.categories.analytics),
        marketing: Boolean(parsed.categories.marketing),
      },
    };
  } catch {
    return null;
  }
}

export function hasConsent(category: keyof ConsentCategories): boolean {
  if (category === 'essential') return true;
  const current = getConsent();
  if (!current) return false;
  return Boolean(current.categories[category]);
}

export function saveConsent(categories?: Partial<ConsentCategories>): ConsentRecord {
  const record: ConsentRecord = {
    version: LEGAL_VERSION,
    timestamp: new Date().toISOString(),
    categories: {
      essential: true,
      analytics: Boolean(categories?.analytics),
      marketing: Boolean(categories?.marketing),
    },
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
      window.dispatchEvent(new CustomEvent('alri:consent-changed', { detail: record }));
    } catch {
      // Ignore storage quota / private mode failures gracefully
    }
  }
  return record;
}
