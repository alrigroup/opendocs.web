/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLR (ALRI GROUP LICENSE RESERVED).
 */

/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Set to `1` by `npm run demo` to allow the loopback manifest simulator. */
  readonly VITE_LOCAL_DOCS?: string;
  /** Loopback origin of the local GitHub simulator (default `http://127.0.0.1:9681`). */
  readonly VITE_LOCAL_DOCS_ORIGIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
