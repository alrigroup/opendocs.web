# opendocs.web — Technical Manual

> **Summary:** Public documentation portal for ALRI GROUP open-source projects: a React/Vue single-bundle frontend served by ARWE, backed by a Node.js synchronization worker that indexes public GitHub repositories and their SHA-256-pinned manifests.

> **Division:** ALRI Development | **Maintainer Team:** Core Infrastructure | **License:** ARGLR

---

## 1. Scope and Status

| Item | State |
| :--- | :--- |
| Sync worker (`worker/`) | Implemented, tested, running against `alrigroup` |
| Integrity gate + renderer | Implemented, tested |
| Frontend shell / navigation / search | Implemented (wireframe-quality visuals, Fase 1) |
| Final Sovereign Monochrome polish | Pending (Fase 3, requires board approval) |
| ARWS routing + ALRIOS packaging | Declared in `config.arwe` / `*.arappmake`; not yet applied on staging |
| Worker schema duplication | Vendored from `opendocs-compiler`; keep in sync |

---

## 2. Architecture

```text
GitHub (org: alrigroup, public repos only)
   │  ETag polling every 30s
   ▼
opendocs.worker (Node 20, 127.0.0.1:9680)
   ├─ validates alri-opendocs.arod (JSON Schema 2020-12 + division registry)
   ├─ SHA-256 of raw bytes
   ├─ pins raw URL to the commit SHA of the default branch
   └─ atomic cache: data/index.json
   │  GET /arapi/opendocs/index.json
   ▼
ARWS (TLS 1.3, reverse proxy) ──► ARWE (memfd zero-copy static bundle)
   │
   ▼
Browser (React shell + Vue island)
   ├─ fetch index → allowlist + structure validation
   ├─ fetch manifest from raw.githubusercontent.com (pinned SHA)
   ├─ SHA-256 via Web Crypto → constant-time compare
   └─ parse → render typed blocks (no HTML)
```

---

## 3. Frontend

### 3.1 Stack

React 19 (shell, routing, state, integrity gate) + Vue 3.5 (document body island) + TypeScript
5.7 + Vite 6 + Tailwind CSS v4. Vite emits exactly `main.js` and `main.css`
(`cssCodeSplit: false`), and `rebuild.mjs` produces `main.arhtml` and fails the build if an inline
`<script>` or `<style>` is present.

### 3.2 Module map

| Path | Responsibility |
| :--- | :--- |
| `src/App.tsx` | Layout, route resolution, keyboard shortcut, sidebar/search state. |
| `src/hooks/useOpenDocs.ts` | Index fetch, repository resolution, verified manifest fetch. |
| `src/hooks/useHashRoute.ts` | Hash routing (`#/docs/<division>/<repo>`) — no server rewrites needed. |
| `src/services/opendocsClient.ts` | HTTP client, index normalization, integrity gate. |
| `src/utils/crypto.ts` | `sha256Hex` (Web Crypto) and `constantTimeHexEqual`. |
| `src/utils/sanitize.ts` | URL allowlists, clamping, hash shortening. |
| `src/utils/arod.ts` | Browser-side structural parser; unknown blocks are dropped. |
| `src/components/vue/` | `BlockStream.vue` island + React bridge (`BlockStreamHost.tsx`). |
| `worker/` | Sync engine, GitHub client, index store, HTTP API. |

### 3.3 State machine

```text
idle → loading → verified
              └→ failed (network | http | too_large | hash_mismatch | invalid_json | invalid_schema | unsafe_url)
```

`failed` always renders `IntegrityErrorPage`; the manifest is never partially rendered.

### 3.4 Security invariants enforced in code

1. Manifest fetch requires `https://raw.githubusercontent.com/...` (`isManifestUrl`).
2. SHA-256 must match the index digest (`constantTimeHexEqual`) **before** `JSON.parse`.
3. Payload hard cap: 5 MiB (declared and actual size).
4. Images only from `raw.githubusercontent.com` / `cdn.alrigroup.com`, safe extensions, `<img>` only.
5. Links only to `github.com`, `raw.githubusercontent.com`, `cdn.alrigroup.com`, HTTPS.
6. No `innerHTML`, `dangerouslySetInnerHTML`, `v-html`, `eval`, `new Function` anywhere.
7. Unknown block types are ignored; structural violations abort rendering.

### 3.5 Routing and deep links

`#/docs/<division-id>/<repository>` keeps navigation client-side, which matches ARWE's
`route.path=/*` static routing and requires no server-side fallback.

---

## 4. Sync Worker

### 4.1 Configuration

See `.env.template`. `loadConfig` validates ports, intervals (minimum 30 s), organization slugs and
token shape before the process starts.

### 4.2 Sync algorithm

1. `GET /orgs/{org}/repos?type=public&per_page=100&page=N` with per-page ETags.
2. Skip `private !== false`, `archived`, `disabled`, or `visibility !== 'public'`.
3. `GET https://raw.githubusercontent.com/{full_name}/{default_branch}/alri-opendocs.arod` with
   per-repository ETag (`If-None-Match`); `304` reuses the cached entry.
4. Validate the manifest (JSON Schema + canonical division + repository identity match).
5. Compute SHA-256 over the exact bytes returned by GitHub.
6. Resolve the branch head SHA (`/repos/{full}/{branch}/git/ref/heads/{branch}`) and rewrite the
   served URL to `raw.githubusercontent.com/{full}/{commit_sha}/alri-opendocs.arod`, eliminating
   CDN staleness between synchronization and browsing.
7. Persist the consolidated index atomically (`temp + fsync + rename`).
8. On failure, keep the previous entry for that repository; after 5 consecutive failures the
   circuit breaker opens for 30 s.

### 4.3 API contracts

`GET /arapi/opendocs/index.json`

```json
{
  "schema_version": "1.0.0",
  "generated_at": "2026-12-10T16:00:00.000Z",
  "sync_interval_seconds": 30,
  "divisions": [
    {
      "id": "alri-development",
      "name": "ALRI Development",
      "repositories": [
        {
          "name": "example-sdk",
          "full_name": "alrigroup/example-sdk",
          "division": "ALRI Development",
          "division_id": "alri-development",
          "team": "Core Infrastructure",
          "version": "1.2.0",
          "license": "ARGLP",
          "status": "stable",
          "default_branch": "main",
          "github_url": "https://github.com/alrigroup/example-sdk",
          "arod_raw_url": "https://raw.githubusercontent.com/alrigroup/example-sdk/<commit>/alri-opendocs.arod",
          "sha256": "e3b0c442…",
          "ref": "<commit>",
          "updated_at": "2026-12-10T12:00:00.000Z"
        }
      ]
    }
  ]
}
```

Headers: `Content-Type: application/json; charset=utf-8`, `Cache-Control: public, max-age=15`,
strong `ETag` (SHA-256 of the JSON body), `X-Content-Type-Options: nosniff`, `X-ALRI-Trace-ID`.
`304` is returned for a matching `If-None-Match`.

`GET /arapi/opendocs/health` (cache `no-store`):

```json
{
  "status": "ok",
  "last_sync_at": "2026-12-10T16:00:00.000Z",
  "last_sync_status": "success",
  "circuit_breaker": "CLOSED",
  "indexed_repos": 4
}
```

Only `GET`/`HEAD` are accepted on those two paths; everything else is `404`/`405`.

---

## 5. Threat Model

| Threat | Control |
| :--- | :--- |
| Tampered manifest | SHA-256 from the ALRI-controlled index, verified in-browser before parsing. |
| Malicious Markdown | Manifest only carries typed blocks; the renderer never evaluates HTML. |
| SVG script injection | `.svg` rendered via `<img>` only, never inlined. |
| Index tampering | URL allowlist + digest format validation in `normalizeIndex`. |
| Private repository leak | Worker discards anything not explicitly public before content fetch. |
| Token exfiltration | Token read from env, never logged (`redactContext`), never sent to the browser. |
| SSRF | Worker only talks to `api.github.com` / `raw.githubusercontent.com`; redirects disabled. |
| Manifest DoS | 5 MiB cap, chapter/section/block caps in the browser parser. |

Residual risk: the worker trusts GitHub's SHA-256 of the served bytes; pinning to a commit SHA
removes the CDN race but does not protect against a compromised GitHub account. Protecting against
that requires signed manifests (future work).

---

## 6. Deployment

### 6.1 ARWE

`config.arwe` declares `opendocs-web` on `127.0.0.1:3016`, host `opendocs.alrigroup.com` /
`opendocs.localhost`, `route.path=/*`, and the single `[unit:main]` bundle.

### 6.2 ARWS

Add these routes **before** the static `/*` route:

```ini
"opendocs.alrigroup.com/arapi/opendocs/*" = 127.0.0.1:9680
"opendocs.localhost/arapi/opendocs/*"     = 127.0.0.1:9680
```

### 6.3 ALRIOS packaging

- `opendocs.web.arappmake` (runtime `native`): `node rebuild.mjs` → `$ARWE_BUILD build . --out $STAGING/build`.
- `opendocs.worker.arappmake` (runtime `node`): `npm run build:worker` + production dependency staging.

Both manifests must be validated on an ALRIOS staging host before the first release (`armake`
was not available in this environment).

---

## 7. Testing

```bash
npm test        # 31 tests
npm run check   # tsc (frontend + worker)
node rebuild.mjs
```

Coverage:

- **Crypto/integrity**: known SHA-256 vector, constant-time comparison, mismatch rejection,
  unsafe URL rejection, oversized payload rejection.
- **Parser**: unknown blocks dropped, broken structures fail closed.
- **Sync engine**: private/archived filtering, 304 reuse, schema failure, identity mismatch,
  non-canonical division, registry ordering, commit pinning.
- **API**: 200/304/404/405, headers, health, atomic store persistence, config validation, log redaction.

---

## 8. Known Issues and Next Steps

1. **Schema duplication**: `worker/schema/*.json` is a copy of `opendocs-compiler/schema/*.json`.
   A CI check (or a published package) should fail when the two diverge.
2. **Ref parsing**: `refFromUrl` assumes the ref has no `/`. Branch names containing slashes must
   be pinned to a commit SHA (the normal path) to remain unambiguous.
3. **ARWE default CSP** (`core/arwe_server.c`) is permissive (`'unsafe-inline'`,
   `'unsafe-eval'`). This portal does not need them; the gateway profile must be tightened on
   staging before go-live.
4. **Visual design**: current UI uses the real tokens but is intentionally structural; Fase 3
   applies the full Sovereign Monochrome polish.
5. **Observability**: `X-ALRI-Trace-ID` is propagated but not yet exported to any metrics sink.
