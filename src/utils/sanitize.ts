/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

const MANIFEST_HOST = 'raw.githubusercontent.com';
const LINK_HOSTS = new Set(['github.com', 'www.github.com', 'raw.githubusercontent.com', 'cdn.alrigroup.com']);
const IMAGE_HOSTS = new Set([MANIFEST_HOST, 'cdn.alrigroup.com']);
const SAFE_IMAGE_EXTENSIONS = new Set(['png', 'webp', 'jpg', 'jpeg', 'gif', 'svg']);

/** Only HTTPS URLs are ever accepted. */
export function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export function isManifestUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname === MANIFEST_HOST;
  } catch {
    return false;
  }
}

export function isSafeLink(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && LINK_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}

export function isSafeImage(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !IMAGE_HOSTS.has(url.hostname)) return false;
    const extension = url.pathname.split('.').pop()?.toLowerCase() ?? '';
    return SAFE_IMAGE_EXTENSIONS.has(extension);
  } catch {
    return false;
  }
}

/** Returns the href only when it passes the allowlist; otherwise the caller renders plain text. */
export function safeHref(value: string | undefined): string | null {
  if (!value) return null;
  return isSafeLink(value) ? value : null;
}

/** Truncates untrusted strings before rendering them in tight UI surfaces. */
export function clampText(value: string, maxLength: number): string {
  return value.length > maxLength ? `${value.slice(0, maxLength - 1)}…` : value;
}

export function shortHash(hash: string, head = 8, tail = 4): string {
  if (!/^[a-f0-9]{64}$/.test(hash)) return hash;
  return `${hash.slice(0, head)}…${hash.slice(-tail)}`;
}
