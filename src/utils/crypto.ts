/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

const HEX64 = /^[a-f0-9]{64}$/;

/**
 * Web Crypto is only exposed in secure contexts (HTTPS or localhost). Without it the
 * portal cannot verify a digest, so callers must fail with a readable message instead
 * of a TypeError from `crypto.subtle.digest`.
 */
export function isWebCryptoAvailable(): boolean {
  return typeof globalThis.crypto?.subtle?.digest === 'function';
}

/** SHA-256 of raw bytes using the native Web Crypto API. */
export async function sha256Hex(data: ArrayBuffer | Uint8Array): Promise<string> {
  const view = data instanceof Uint8Array ? data : new Uint8Array(data);
  const buffer = view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength);
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return toHex(new Uint8Array(digest));
}

/**
 * Compares two lowercase hex digests without early exit.
 * The hash is public, so this is defense in depth rather than a secret comparison.
 */
export function constantTimeHexEqual(left: string, right: string): boolean {
  if (!HEX64.test(left) || !HEX64.test(right)) return false;
  let diff = 0;
  for (let index = 0; index < 64; index += 1) {
    diff |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return diff === 0;
}

export function isSha256Hex(value: string): boolean {
  return HEX64.test(value);
}

function toHex(bytes: Uint8Array): string {
  let output = '';
  for (const byte of bytes) {
    output += byte.toString(16).padStart(2, '0');
  }
  return output;
}
