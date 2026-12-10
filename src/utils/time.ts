/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

export interface FormattedInstant {
  iso: string;
  /** Absolute date in the viewer's locale and time zone. */
  label: string;
  /** Human relative distance, e.g. "3 days ago". */
  relative: string;
}

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 365 * 24 * 60 * 60],
  ['month', 30 * 24 * 60 * 60],
  ['week', 7 * 24 * 60 * 60],
  ['day', 24 * 60 * 60],
  ['hour', 60 * 60],
  ['minute', 60],
];

/**
 * Formats a stored UTC instant for display. The stored value is never rewritten: the
 * conversion to the viewer's time zone happens here, in the browser.
 */
export function formatInstant(value: string | null | undefined): FormattedInstant | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const seconds = (date.getTime() - Date.now()) / 1000;
  const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) {
      return {
        iso: date.toISOString(),
        label: new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date),
        relative: relative.format(Math.round(seconds / size), unit),
      };
    }
  }

  return {
    iso: date.toISOString(),
    label: new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date),
    relative: relative.format(0, 'second'),
  };
}

/** Short commit form used in provenance rows. */
export function shortCommit(value: string | undefined): string | null {
  return value && /^[a-f0-9]{40}$/.test(value) ? value.slice(0, 12) : null;
}
