# opendocs.web — Technical Manual

> **Summary:** Public documentation portal for ALRI GROUP open-source projects. A React/Vue single-bundle frontend served by ARWE consumes pre-processed documents from the OpenDocs worker, which is the only component that talks to GitHub.

> **Division:** ALRI Development | **Maintainer Team:** Core Infrastructure | **License:** ARGLP

---

## 1. Scope and Status

| Item | State |
| :--- | :--- |
| Sync worker (`worker/`) | Implemented, tested, running against `alrigroup` |
| Backend-first delivery (`/arapi/opendocs/docs/*`) | Implemented, tested |
| Integrity gate + renderer | Implemented, tested |
| Frontend shell / navigation / search | Implemented (wireframe-quality visuals, Fase 1) |
| Final Sovereign Monochrome polish | Pending (Fase 3, requires board approval) |
| ARWS routing + ALRIOS packaging | Deployed: web unit and worker both run under ALRIOS (worker autostarts, no systemd, no registrar) |
| Worker schema duplication | Vendored from `opendocs-compiler`; keep in sync |

---

## 2. Architecture (Backend-First)

```text
GitHub (org: alrigroup, public repos only)
   │  ETag polling every 60s — the only outbound GitHub client in the system
   ▼
opendocs.worker (Node 20, 127.0.0.1:9680)
   ├─ filters private / archived / disabled repositories
   ├─ validates alri-opendocs.arod (JSON Schema 2020-12 + division registry)
   ├─ caches the manifest byte-for-byte, so its SHA-256 stays verifiable
   ├─ serves GET /arapi/opendocs/index.json         (light catalogue)
   ├─ serves GET /arapi/opendocs/docs/:division/:repo (pre-processed document)
   └─ persists data/index.json + data/docs/<division>/<repo>.json atomically
   │  same-origin HTTP
   ▼
ARWS (TLS 1.3, reverse proxy) ──► ARWE (memfd zero-copy static bundle)
   │
   ▼
Browser (React shell + Vue island)
   ├─ fetch /arapi/opendocs/index.json            → catalogue, sidebar, search
   ├─ fetch /arapi/opendocs/docs/<division>/<repo> → document
   ├─ SHA-256 via Web Crypto → constant-time compare with the index digest
   └─ parse → render typed blocks (no HTML)
```

The browser never contacts `raw.githubusercontent.com`, `api.github.com` or any third-party
origin to load a document. `connect-src` can therefore be reduced to `'self'`.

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
| `src/hooks/useOpenDocs.ts` | Index fetch, repository resolution, document fetch. |
| `src/hooks/useHashRoute.ts` | Hash routing (`#/docs/<division>/<repo>[/<anchor>]`) — no server rewrites needed. |
| `src/services/opendocsClient.ts` | Index/document client, entry normalization, integrity gate. |
| `src/utils/crypto.ts` | `sha256Hex` (Web Crypto) and `constantTimeHexEqual`. |
| `src/utils/sanitize.ts` | URL allowlists for images and links, clamping, hash shortening. |
| `src/utils/arod.ts` | Browser-side structural parser; unknown blocks are dropped. |
| `src/components/vue/` | `BlockStream.vue` island + React bridge (`BlockStreamHost.tsx`). |
| `worker/` | Sync engine, GitHub client, document cache, HTTP API. |

### 3.3 State machine

```text
idle → loading → verified
              └→ failed (network | http | not_found | too_large | hash_mismatch |
                        invalid_json | invalid_schema | unsafe_url)
```

`failed` always renders `IntegrityErrorPage`; the document is never partially rendered.

### 3.4 Security invariants enforced in code

1. Document requests go only to `/arapi/opendocs/docs/<division>/<repo>` (`DOC_ENDPOINT` regex);
   absolute, cross-origin, query-carrying or traversing endpoints are rejected before `fetch`.
2. The digest from the index must match the SHA-256 of the served bytes
   (`constantTimeHexEqual`) **before** `JSON.parse`.
3. Payload hard cap: 5 MiB (declared and actual size).
4. Images only from `raw.githubusercontent.com` / `cdn.alrigroup.com`, safe extensions, `<img>` only.
5. Links only to `github.com`, `raw.githubusercontent.com`, `cdn.alrigroup.com`, HTTPS.
6. No `innerHTML`, `dangerouslySetInnerHTML`, `v-html`, `eval`, `new Function` anywhere.
7. Unknown block types are ignored; structural violations abort rendering.
8. Entries whose `doc_endpoint` does not equal `/arapi/opendocs/docs/<division_id>/<name>` are
   discarded by `normalizeIndex`.

### 3.5 Routing and deep links

`#/docs/<division-id>/<repository>[/<anchor>]` keeps navigation client-side, which matches ARWE's
`route.path=/*` static routing and requires no server-side fallback.

The anchor is part of the route (`section-overview`, `chapter-architecture`, `credits`) instead of
a bare `#section-…`. A bare fragment replaces the whole hash, so the router would parse it as an
unknown route and silently navigate home — the bug where clicking a chapter in the sidebar opened
the portal overview. `DocumentPage` scrolls to the decoded anchor after the manifest is verified,
and the sidebar, table of contents, section navigation and cover link all generate that route.

### 3.6 Layout and motion

| Area | Behaviour |
| :--- | :--- |
| Home | Editorial masthead (title, one-line description, an index-status panel) followed by a row-based library grouped by division. No permanent sidebar, no decorative hero card. |
| Document, desktop | A project-scoped rail (`.sticky`, `lg:flex`) with the document outline, scroll-spy, lead, version and links back to the library. The in-page table of contents is hidden from `lg` up because the rail replaces it. |
| Document, mobile | The hamburger opens a drawer (`top-[4.75rem]`, `inert` while closed) with the full division/repository tree, the current document outline and an "All projects" link. |
| Header | Translucent semantic surface (`--bg-panel`, 18 px backdrop blur), compacting on scroll, brand lockup on the left, breadcrumb inside a document. |
| Motion | Route-level fade-up, staggered cards, card lift, arrow/icon transitions, theme icon pop, drawer slide and a scroll-linked reading-progress line. Every animation is disabled by the existing `prefers-reduced-motion` rule. |
| Dialogs | Search and export use `src/hooks/useDialog.ts`: initial focus, Tab/Shift+Tab wrap, Escape to close, body scroll lock and focus restoration to the trigger. The application shell is `inert` (and `aria-hidden` through it) while a dialog is open. |
| Keyboard | A skip link is the first focusable element and jumps to `#main-content` (`tabIndex={-1}`). Theme and dialog controls expose `aria-label`/`aria-expanded` and honour reduced motion. |

### 3.7 Exports

The reader offers four exports from the cover (`Export`) and from the modal in
`src/components/modals/ExportModal.tsx`. Everything happens in the browser: the worker has no
export route, no conversion job and no download telemetry.

| Format | Implementation | Guarantee |
| :--- | :--- | :--- |
| `.md` | `convertDocument('markdown', …)` in `src/export/documentExport.ts` | YAML front matter, every block type, fence length chosen from the code content |
| `.txt` | `convertDocument('plaintext', …)` | Uppercase headings, underline rules, 96-column wrapping, ASCII tables |
| `.arod` | `createExportFile('arod', …, { raw })` | **Exact bytes** returned by the worker. `fetchDocument` keeps the verified `Uint8Array`, so downloading never re-serializes JSON and the SHA-256 still matches the index |
| `.pdf` | `printDocument()` + the `@media print` block in `src/index.css` | The browser print engine paginates an A4 manual; the layout, header, rail, drawer, footer, TOC and copy buttons are `print:hidden` |

`convertDocument` slices the work: it yields to the event loop after 8 ms or every 32 blocks,
reports real progress and honours an `AbortSignal` (the modal's Cancel button). A minimum 500 ms
display keeps the progress line readable; the bar also carries a CSS shimmer so it never looks
frozen. `exportFilename` produces `<repo>-v<version>-<digest8>.<ext>` with only filesystem-safe
characters.

Printing from either theme repaints through the semantic tokens under `@media print`, so the
PDF is always black on white. `DocumentPage` adds a print-only header with repository, version,
license, status, digest and source URL, and hides the interactive Previous/Next navigation.

### 3.8 Ownership and credits

Each document closes with a `CreditsPanel` (`src/components/reader/CreditsPanel.tsx`), linked from
the cover ("Ownership and credits") and from the table of contents, that renders only data already
served by the worker or bound to the document:

| Row | Source |
| :--- | :--- |
| Asset owner | Portal constant (`ALRI Group`) |
| Division / maintainer team / lead | `metadata` of the digest-verified manifest |
| Documentation updated | `source.docs_updated_at`, formatted in the viewer's locale and time zone via `Intl` |
| Documentation commit | `source.docs_ref` (12-char form) |
| Document digest | SHA-256 recomputed by the browser |
| Ownership record | `source.ownership.path` + digest of `alri-responsibility.arord` |
| Contributors | Outbound link to `github.com/<repo>/graphs/contributors` |

Two invariants:

1. **No third-party request.** Contributors are a link, never a fetch, so `connect-src 'self'`
   stays intact and credits cannot leak a request to GitHub.
2. **No client-side guessing.** A document whose index entry has `ownership_sha256: null` renders
   an `Unclaimed` badge and `not declared` for the lead instead of inventing a value.

### 3.9 Typography, icons and static assets

`public/fonts/` contains one variable WOFF2 per family plus its OFL license text:

| File | Family | Approx. size |
| :--- | :--- | :--- |
| `fonts/space-grotesk.woff2` | Space Grotesk (UI) | 22 kB |
| `fonts/syne.woff2` | Syne (display) | 34 kB |
| `fonts/jetbrains-mono.woff2` | JetBrains Mono | 23 kB |

`src/fonts.css` declares the three `@font-face` rules with `font-display: swap`; `src/index.css`
imports it before the tokens. The old Google Fonts `<link>`/preconnect tags are gone, so the
portal makes no cross-origin request and the strict CSP also covers fonts (`font-src 'self'`).
Keep the license files when adding or replacing a family.

`public/og.png` (1200×630) backs `og:image`/`twitter:image`; `public/apple-touch-icon.png`
(180×180) backs the iOS home-screen icon; `public/favicon.svg` remains the tab icon.
`og:image:width`, `og:image:height` and `og:image:alt` are declared so crawlers can render the
card without guessing. `public/robots.txt` and `public/sitemap.xml` stay at the repository root of
`public/`.

ARWE packs a fixed set of static section names (`core/arwe_builder.c`). When a new top-level
asset is added under `public/`, add it to that list in the ARWE repository and register a content
type in `core/arwe_server.c` (PNG and WOFF2 are now mapped). `node rebuild.mjs` also copies the
root `LICENSE` to `dist/LICENSE.txt` so the footer's ARGLP link works from inside the bundle.

---

## 4. Sync Worker

### 4.1 Configuration

See `.env.template`. `loadConfig` validates ports, intervals (60 s default, 30 s minimum),
organization slugs and token shape before the process starts. `OPENDOCS_LOCAL_GITHUB_URL`
(loopback only) plus `OPENDOCS_ALLOW_LOCAL_SOURCE=1` switch the client to the demo simulator;
without both, the worker talks exclusively to the official GitHub origins.

`OPENDOCS_REQUIRE_OWNERSHIP` (default `1`) is the enforcement switch for
`alri-responsibility.arord`: when on, a manifest without `source.ownership.sha256` is rejected with
a sync warning and the repository is not indexed. Set it to `0` only during a migration window,
where such repositories are published with `ownership_sha256: null` and flagged *unclaimed*.

`OPENDOCS_GITHUB_TOKEN_FILE` overrides the default token file location. When the variable is unset,
the worker reads `<OPENDOCS_DATA_DIR>/github-token`; under ALRIOS that is
`<arcore>/data/opendocs-worker/github-token` (mode `0600`). A token in `OPENDOCS_GITHUB_TOKEN`
always wins, which keeps local runs and CI working.

### 4.2 Sync algorithm

1. `GET /orgs/{org}/repos?type=public&per_page=100&page=N` with per-page ETags.
2. Skip `private !== false`, `archived`, `disabled`, or `visibility !== 'public'`.
3. `GET https://raw.githubusercontent.com/{full_name}/{default_branch}/alri-opendocs.arod` with
   per-repository ETag (`If-None-Match`); `304` reuses both the index entry and the cached document.
4. Validate the manifest (JSON Schema + canonical division + repository identity match) and, when
   enforcement is on, require a bound ownership record (`source.ownership.sha256`).
5. Compute SHA-256 over the exact bytes returned by GitHub and cache those bytes verbatim.
6. Resolve the branch head SHA (`/repos/{full}/{branch}/git/ref/heads/{branch}`) to record the
   commit that produced the document, and carry `lead`, `ownership_sha256` and `docs_updated_at`
   from the manifest into the index entry.
7. Persist the consolidated index (`temp + fsync + rename`) and each document under
   `data/docs/<division>/<repo>.json`; documents that leave the index are deleted.
8. On failure, keep the previous entry and cached document; after 5 consecutive failures the
   circuit breaker opens for 30 s.

If the index survives a restart but the document cache does not, the next sync refetches the bytes
even when GitHub answers `304` — the worker never serves a document it cannot vouch for.

### 4.3 API contracts

`GET /arapi/opendocs/index.json` — light catalogue, no raw URLs:

```json
{
  "schema_version": "1.0.0",
  "generated_at": "2026-12-10T16:00:00.000Z",
  "sync_interval_seconds": 60,
  "divisions": [
    {
      "id": "alri-development",
      "name": "ALRI Development",
      "repositories": [
        {
          "name": "example-sdk",
          "full_name": "alrigroup/example-sdk",
          "title": "Example SDK",
          "division": "ALRI Development",
          "division_id": "alri-development",
          "team": "Core Infrastructure",
          "version": "1.2.0",
          "license": "ARGLP",
          "status": "stable",
          "github_url": "https://github.com/alrigroup/example-sdk",
          "doc_endpoint": "/arapi/opendocs/docs/alri-development/example-sdk",
          "sha256": "e3b0c442…",
          "ref": "<commit>",
          "updated_at": "2026-12-10T12:00:00.000Z",
          "lead": "alexsanderalri",
          "ownership_sha256": "<64-hex digest of alri-responsibility.arord>",
          "docs_updated_at": "2026-12-10T11:00:00.000Z"
        }
      ]
    }
  ]
}
```

Headers: `Content-Type: application/json; charset=utf-8`, `Cache-Control: public, max-age=15`,
strong `ETag` (SHA-256 of the JSON body), `X-Content-Type-Options: nosniff`, `X-ALRI-Trace-ID`.
`304` is returned for a matching `If-None-Match`.

`GET /arapi/opendocs/docs/:division/:repo` — validated, pre-processed document:

```text
200  Content-Type: application/json; charset=utf-8
     ETag: "<sha256>"
     Cache-Control: public, max-age=30
     X-Content-Type-Options: nosniff
     X-ALRI-Trace-ID: <uuid>

     <exact manifest bytes as GitHub served them>

304  If-None-Match matches the document digest (no body)
404  unknown division, unknown repository, private repository or invalid slug
```

Slugs are validated before lookup: `:division` must match `^[a-z0-9-]{1,64}$` and `:repo`
`^[A-Za-z0-9._-]{1,128}$`, with `.`/`..` rejected. Traversal, uppercase divisions, extra path
segments and percent-encoded separators all answer `404`.

`GET /arapi/opendocs/health` (cache `no-store`):

```json
{
  "status": "ok",
  "last_sync_at": "2026-12-10T16:00:00.000Z",
  "last_sync_status": "success",
  "sync_interval_seconds": 60,
  "circuit_breaker": "CLOSED",
  "indexed_repos": 4,
  "cached_docs_count": 4,
  "require_ownership": true,
  "declared_ownership": 4
}
```

Only `GET`/`HEAD` are accepted; everything else is `404`/`405`.

---

## 5. Threat Model

| Threat | Control |
| :--- | :--- |
| Tampered document in transit | SHA-256 from the index, verified in-browser before parsing. |
| Malicious Markdown | Manifest only carries typed blocks; the renderer never evaluates HTML. |
| SVG script injection | `.svg` rendered via `<img>` only, never inlined. |
| Index tampering | `doc_endpoint` shape validation + digest format validation in `normalizeIndex`. |
| Path traversal (API) | Slug regexes plus `.`/`..` rejection before any store lookup. |
| Private repository leak | Worker discards anything not explicitly public before content fetch. |
| Token exfiltration | Token read from env, never logged (`redactContext`), never sent to the browser. |
| SSRF | Worker only talks to `api.github.com` / `raw.githubusercontent.com`; redirects disabled. |
| Document DoS | 5 MiB cap on worker fetch and browser read; parser caps chapters/sections/blocks. |
| Cache poisoning on disk | Cached documents are only loaded when their digest matches the persisted index. |
| Ownership spoofing | `lead` and `ownership_sha256` travel inside the digest-verified manifest; a repository without a bound record is not indexed. |
| Impersonation in credits | Credits render only `metadata.lead` from the manifest plus a link to GitHub; the browser never fetches or trusts a third party. |

Residual risk: the ownership record is bound by digest, not signed, so a compromised GitHub
account could rotate the lead and recompile coherently. Signed manifests are future work.

Other residual risk: the worker trusts GitHub's bytes at sync time. Pinning the recorded `ref` and
verifying the digest removes CDN races but does not protect against a compromised GitHub account;
that requires signed manifests (future work).

---

## 6. Deployment

### 6.1 ARWE

`config.arwe` declares `opendocs-web` on `127.0.0.1:3016`, host `opendocs.alrigroup.com` /
`opendocs.localhost`, `route.path=/*`, and the single `[unit:main]` bundle.

Vite copies `public/` into `dist/`, so ARWE packs `robots.txt`, `sitemap.xml`, `favicon.svg`,
`og.png`, `apple-touch-icon.png`, the three `fonts/*.woff2` files and their OFL licenses as ordinary
static sections. `node rebuild.mjs` adds `dist/LICENSE.txt` for the footer link. ARWE serves all of
them from the container with the matching content type (`font/woff2`, `image/png`, `text/plain`).

The sitemap lists the portal root only: documents are fragment routes (`/#/docs/…`), which a
crawler treats as the same resource. Real per-document URLs need History API routing plus an ARWE
fallback route.

### 6.2 ARWS

`/arapi/opendocs/*` is a regular nested rule in `storage/arws/arws.cfg`; no dynamic registration
or companion process is involved:

```text
"opendocs.alrigroup.com/arapi/opendocs/*" = http://127.0.0.1:9680
"opendocs.localhost/arapi/opendocs/*"     = http://127.0.0.1:9680
```

ARWS keeps the leading `/` on quoted route keys for the router while storing the configuration key
in its canonical `host/path` form. Nested rules therefore parse, deduplicate against dynamic
registrations, and survive reloads without rewriting the file on every restart.

Headers required by the app: `ETag`, `Content-Length` and `X-ALRI-Trace-ID` must pass through
unchanged; do not enable response compression on `/arapi/opendocs/*` (the digest is compared over
the raw bytes).

### 6.3 Content-Security-Policy

The browser needs only same-origin connectivity:

```text
default-src 'self';
script-src 'self';
style-src 'self' 'unsafe-inline';
font-src 'self';
img-src 'self' data: blob: https://raw.githubusercontent.com https://cdn.alrigroup.com;
connect-src 'self';
media-src 'self';
object-src 'none';
base-uri 'self';
form-action 'none';
```

`vite.config.ts` injects that policy as a `<meta http-equiv="Content-Security-Policy">` tag only
for the production build. It is not committed in `index.html` because the Vite dev server needs
inline React Refresh code; the development server therefore keeps its own relaxed policy. The
ARWE header (`core/arwe_server.c`) is still permissive (`'unsafe-inline'`, `'unsafe-eval'`,
`connect-src https:`), but a meta policy and a header policy are enforced together, so the stricter
meta policy wins in the browser. The gateway header must still be tightened before go-live.

### 6.4 ALRIOS packaging

- `opendocs.web.arappmake` (runtime `native`): `node rebuild.mjs` → `$ARWE_BUILD build . --out $STAGING/build`.
  The package also carries its `*.arappmake` manifest; without it the supervisor extracts the
  bundle but never registers the application.
- `opendocs.worker.arappmake` (runtime `node`): `npm run build:worker` compiles the TypeScript
  modules and `esbuild` bundles `worker/alrios-entry.mjs` (launcher + worker + Ajv) into the single
  ESM file `worker/alrios-bundle.mjs`. The package carries the bundle, the vendored schema and
  `package.json` only — no `node_modules`. `armake build` deletes the generated
  `worker/dist/` and `worker/alrios-bundle.mjs` from the source tree after packaging (both
  gitignored); rebuild them before running local checks.

The worker is an ALRIOS application listed in `autostart.cfg`. The supervisor extracts it to
`programfiles/opendocs-worker` and starts it with the system Node runtime; the launcher derives
`OPENDOCS_DATA_DIR` from its own location (`<arcore>/data/opendocs-worker`) and points
`OPENDOCS_SCHEMA_DIR` at the bundled schema, so the package itself stays read-only.

Secrets never enter the supervisor environment. The GitHub token lives in
`<arcore>/data/opendocs-worker/github-token` (mode `0600`, owner `alrios`); the worker reads it at
startup and only logs `token_configured: true`. `OPENDOCS_GITHUB_TOKEN` still takes precedence
when set, which keeps local runs and CI working.

A package is not deployable until it carries a manifest: the supervisor ignores an archive that
does not declare `name`, `runtime` and `entry`.

### 6.5 Production checklist

- [x] `npm run check`, `npm test` and `node rebuild.mjs` green; bundle holds no inline script or style.
- [x] ARWE container built with the ALRIOS builder on the target host (same glibc/libssl ABI) and
      packed with the sixteen static sections (fonts, social card, icons, license).
- [x] Web unit registered, started and verified through the gateway (HTML, CSS, JS, WOFF2, PNG).
- [x] Worker healthy on `127.0.0.1:9680`, token configured, thirteen repositories indexed, no errors.
- [x] Worker runs as an ALRIOS application (`autostart.cfg`, runtime `node`, bundle entry); no
      `opendocs-worker*.service` units and no route registrar; token file `0600` in the data dir.
- [x] `/arapi/opendocs/index.json` and document endpoints served through the gateway.
- [ ] Public DNS record for the portal host.
- [ ] Gateway CSP header tightened (the meta policy already wins in the browser).

---

## 7. Testing

```bash
npm test        # 81 tests (frontend, worker, exports, delivery invariants)
npm run check   # tsc (frontend + worker)
node rebuild.mjs
```

Coverage:

- **Crypto/integrity**: known SHA-256 vector, constant-time comparison, mismatch rejection,
  unsafe endpoint rejection, oversized payload rejection.
- **Parser**: unknown blocks dropped, broken structures fail closed.
- **Sync engine**: private/archived filtering, 304 reuse, schema failure, identity mismatch,
  non-canonical division, registry ordering, commit pinning, document caching.
- **Delivery**: index carries `doc_endpoint` and no raw URLs; document route returns 200/304/404/405
  with the digest as `ETag`; traversal, uppercase divisions and extra segments are rejected.
- **Store**: atomic index and document persistence, stale-digest eviction, pruning.
- **Client**: fetches only `/arapi/opendocs/*`, verifies the digest before parsing, maps `404` to
  `not_found`, reports `crypto_unavailable` when `crypto.subtle` is absent (for example on an
  insecure origin), and contains no GitHub host in its source.

---

## 8. Local Demo Environment

`npm run demo` boots the whole stack on loopback, offline:

```text
dev/build-corpus.mjs   compile real docs with opendocs-compiler  → dev/corpus/*.arod + corpus.json
dev/ownership/         generated .arord fixtures for repos that have not migrated
dev/mock-github.mjs    GitHub simulator on 127.0.0.1:9681 (worker-only dependency)
worker                 real worker on 127.0.0.1:9680 with a 60 s interval
vite                   portal on 127.0.0.1:5173, proxying /arapi/opendocs to the worker
```

### 8.1 Corpus

`dev/build-corpus.mjs` discovers every git repository under the ALRI GROUP application directory
that ships a `README.md`, then compiles **only the public ones** — by default the two names in
`dev/public-repositories.json` (`opendocs-compiler`, `opendocs.web`). Every other checkout is
recorded in `corpus.json` as `private: true` and is never compiled or served, so the worker's
visibility filter is exercised rather than bypassed. Production reads GitHub's `visibility` field;
the demo never guesses it. Set `OPENDOCS_DEMO_PUBLIC=a,b` to widen the list.

Ownership is not invented by the script. A repository that ships its own
`alri-responsibility.arord` uses it verbatim; the rest get a generated fixture under
`dev/ownership/<repo>/`, serialized and re-parsed by the real strict grammar. The manifest records
the basename it hashed, so a fixture is never mistaken for a committed declaration. Every generated
fixture defaults to ARGLP. Set `OPENDOCS_DEMO_ROOTS=/path/a:/path/b` to widen or replace the scan,
and `OPENDOCS_DEMO_LEAD=<handle>` to change the fixture lead.

Three synthetic decoys are added on top: one private, one archived and one public without a
manifest. Together with the private checkouts and the two public repositories, the expected sync
line is `indexed: 2, skipped: 20` out of 22 candidates.

### 8.2 Simulator endpoints

| Endpoint | Purpose |
| :--- | :--- |
| `GET /orgs/:org/repos` | Repository list with every compiled repository plus the decoys. |
| `GET /repos/:owner/:repo/git/ref/heads/:branch` | Commit SHA recorded for provenance. |
| `GET /raw/:owner/:repo/:ref/alri-opendocs.arod` | Manifest bytes with `ETag`. |

ETag semantics mirror GitHub (`If-None-Match` → `304`), so the worker's caching path is exercised
rather than bypassed. There is no authentication and no rate limit.

### 8.3 Live organization

`npm run demo:live` skips sections 8.1 and 8.2 entirely: the worker runs in live mode against
`https://api.github.com` and `https://raw.githubusercontent.com`, with no simulator, no corpus and
no local-endpoint opt-in. It is the same code path as production, only on loopback:

```text
worker   real worker on 127.0.0.1:9680, OPENDOCS_DATA_DIR=dev/.state-live, 5 min interval
vite     portal on 127.0.0.1:5173, proxying /arapi/opendocs to the worker
```

`OPENDOCS_GITHUB_TOKEN` is optional for public repositories. One sync costs two REST requests per
repository and the unauthenticated limit is 60 per hour, so a token is recommended. Under ALRIOS
the token is read from `<arcore>/data/opendocs-worker/github-token` instead; the environment
variable remains the override for local runs. Repositories
without a committed `alri-opendocs.arod` or `alri-responsibility.arord` are reported and skipped;
they are never synthesized.

### 8.4 Guardrails

| Control | Where |
| :--- | :--- |
| Worker refuses a local origin without `OPENDOCS_ALLOW_LOCAL_SOURCE=1` | `worker/src/config.ts` |
| Local origin must be `http` on loopback and a bare origin | `worker/src/config.ts` |
| Browser accepts only `/arapi/opendocs/docs/...` endpoints | `src/services/opendocsClient.ts` |
| SHA-256 is still verified before parsing | `src/services/opendocsClient.ts` |
| Document cache only loads files matching the persisted index | `worker/src/docStore.ts` |
| Worker rejects a manifest without a bound ownership record | `worker/src/sync.ts` |
| Only a compiled manifest can claim a lead; the browser never guesses | `src/services/opendocsClient.ts` |

Verified manually in headless Chromium: only the two public repositories are listed, the 17 private
checkouts plus the three decoys are skipped, both color themes render, and with the simulator
stopped the portal still renders the opened document because the browser never needed it.

### 8.4 What the demo does not cover

- Gateway behaviour: ARWS routing, TLS, CDN caching and the header CSP (verified in production,
  outside the demo's loopback scope).
- GitHub rate limits, pagination beyond one page and token authentication.
- HTTP/2, TLS and CDN caching behaviour.

---

## 9. Known Issues and Next Steps

1. **Schema duplication**: `worker/schema/*.json` is a copy of `opendocs-compiler/schema/*.json`.
   A CI check (or a published package) should fail when the two diverge.
2. **ARWE header CSP** (`core/arwe_server.c`) is still permissive (`'unsafe-inline'`,
   `'unsafe-eval'`, `connect-src https:`). The build-time meta policy is stricter and is enforced
   alongside it, but the gateway header itself should be tightened so the guarantee does not
   depend on the HTML tag.
3. **Image delivery**: images still load from `raw.githubusercontent.com`. A future
   `GET /arapi/opendocs/assets/:division/:repo/*` cache route would remove the last client-side
   GitHub dependency and allow `img-src 'self' data:`.
4. **Visual design**: current UI uses the real tokens but is intentionally structural; Fase 3
   applies the full Sovereign Monochrome polish.
5. **Observability**: `X-ALRI-Trace-ID` is propagated but not yet exported to any metrics sink.
6. **Demo ownership may be generated, not declared**: only `opendocs-compiler` and `opendocs.web`
   commit an `alri-responsibility.arord`. Any repository added to `dev/public-repositories.json`
   without a committed record gets a fixture under `dev/ownership/`, so the demo exercises the real
   grammar without editing third-party repositories. Onboarding a repository means committing its
   record and adding its name to the public list.
7. **Contributors are a link, not a list**: the panel links to GitHub because fetching
   `/repos/:owner/:repo/contributors` would reintroduce a third-party origin (and a rate limit).
   A worker-side cache (`GET /arapi/opendocs/contributors/:division/:repo`) would allow rendering
   logins without breaking `connect-src 'self'`.
8. **Ownership is digest-bound, not signed**: a compromised GitHub account could rotate the lead
   and recompile coherently. Signed manifests remain future work.
