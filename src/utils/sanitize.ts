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
const LOOPBACK_ORIGIN = /^http:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/;

/**
 * Local demo mode is a build-time opt-in (`VITE_LOCAL_DOCS=1`) used only by `npm run demo`.
 * It widens the allowlist to a single loopback origin and never affects production bundles.
 */
export function localDocsOrigin(): string | null {
  const env = import.meta.env;
  if (env.VITE_LOCAL_DOCS !== '1') return null;
  const configured = env.VITE_LOCAL_DOCS_ORIGIN?.trim();
  if (configured && LOOPBACK_ORIGIN.test(configured)) return configured;
  return 'http://127.0.0.1:9681';
}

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
    if (url.protocol === 'https:' && url.hostname === MANIFEST_HOST) return true;

    const local = localDocsOrigin();
    return local !== null && url.origin === local && url.pathname.startsWith('/raw/');
  } catch {
    return false;
  }
}

export function isSafeLink(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && LINK_HOSTS.has(url.hostname)) return true;

    const local = localDocsOrigin();
    return local !== null && url.origin === local;
  } catch {
    return false;
  }
}

export function isSafeImage(value: string): boolean {
  try {
    const url = new URL(value);
    const local = localDocsOrigin();
    const trusted =
      (url.protocol === 'https:' && IMAGE_HOSTS.has(url.hostname)) ||
      (local !== null && url.origin === local);
    if (!trusted) return false;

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
