<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.alrigroup.com/alridev_full-v-white.png">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.alrigroup.com/alridev_full-v-black.png">
    <img alt="ALRI Development Logo" src="https://cdn.alrigroup.com/alridev_full-v-white.png" width="280">
  </picture>
</p>

<h1 align="center">opendocs.web</h1>
<p align="center"><em>Public documentation portal for every ALRI GROUP open-source project, organized by division and verified in the browser with SHA-256.</em></p>

> **Company:** ALRI Group | **Division:** ALRI Development | **Team:** Core Infrastructure | **Lead:** @alexsanderalri | **License:** ARGLP
> **Tags:** opendocs, portal, arwe, react, vue, documentation, backend-first

---

## Overview

`opendocs.web` is the public, read-only documentation portal of the ALRI GROUP holding. The
`opendocs.worker` scans public repositories, validates each `alri-opendocs.arod` manifest and
serves it pre-processed on `/arapi/opendocs/docs/:division/:repo`. The browser talks **only** to
that same-origin API and re-verifies the SHA-256 digest **before** parsing or rendering anything.

The portal is **English only (`en-US`)** and needs no authentication, cookies or user accounts.

## Features

- **Contextual navigation**: the global division directory lives on the home page; inside a
  document the desktop rail becomes a project outline with scroll-spy. Mobile keeps the hamburger
  drawer with the full tree.
- **Technical-manual reading experience**: cover page, executive summary, interactive table of
  contents, sequential Previous/Next navigation, a reading-progress line and a `Cmd/Ctrl+K` search
  over verified data.
- **Client-side export**: Markdown, plain text, the byte-identical `.arod` manifest and a
  print-ready PDF, generated in the browser from the verified document. No worker route, no
  upload, and the `.arod` bytes keep matching the published digest.
- **Zero raw HTML**: every block is rendered by typed React/Vue components. No `innerHTML`,
  `dangerouslySetInnerHTML` or `v-html` exists in the codebase.
- **Backend-first delivery**: the browser never calls GitHub. One origin (`/arapi/opendocs/*`),
  so `connect-src 'self'` is sufficient and the portal survives GitHub outages.
- **Integrity gate**: document hash comparison (constant-time, Web Crypto) happens before
  `JSON.parse`; a mismatch discards the payload and shows a dedicated integrity page.
- **Declared ownership**: every document carries the accountable lead, maintainer team and the
  digest of the repository's `alri-responsibility.arord`. The worker refuses to index a manifest
  without one (`OPENDOCS_REQUIRE_OWNERSHIP=1` by default).
- **Credits and provenance**: a closing panel with asset owner, division, team, lead, the
  documentation commit, the document digest and the bound ownership record. Contributors are
  resolved on GitHub and opened as a link, so the portal still contacts no third-party origin.
- **Sovereign Monochrome** design tokens (dark default, light toggle) aligned with the other
  ALRI `.web` repositories, with semantic surfaces, translucent headers and motion that respects
  `prefers-reduced-motion`.
- **Self-hosted typography**: Space Grotesk, Syne and JetBrains Mono ship as three OFL variable
  WOFF2 files inside the bundle. The page makes no Google Fonts request and no third-party
  connection.
- **Accessible dialogs**: search and export share one focus-trapping dialog hook (Escape, Tab
  wrap, scroll lock, focus restore), and the application shell is `inert` while a dialog is open.
  A visible-on-focus skip link targets the main content.
- **Social and install metadata**: Open Graph/Twitter card (`og.png`) and `apple-touch-icon.png`
  are generated locally and served from the same origin.
- **Strict production CSP**: a Vite plugin injects the Content-Security-Policy meta tag at build
  time, so the shipped bundle enforces `default-src 'self'` (the dev server keeps its own policy
  for React Refresh).
- **ARWE-compatible bundle**: single `main.js` + `main.css`, no inline scripts or styles.

## Requirements & Building

- Node.js **20 LTS or newer**
- npm 10+

```bash
npm ci
npm run build          # tsc + vite -> dist/main.js + dist/main.css
npm run build:all      # rebuild.mjs: build + dist/main.arhtml + ARWE invariant checks
npm run build:worker   # tsc -> worker/dist
npm test               # Vitest (frontend + worker)
npm run check          # type-check frontend and worker
```

## Local demo (offline, real documentation)

`npm run demo` runs the entire stack on loopback with a simulated GitHub, using real
documentation compiled by `opendocs-compiler`:

```bash
npm run demo
# portal        http://127.0.0.1:5173/
# index API     http://127.0.0.1:9680/arapi/opendocs/index.json
# mock GitHub   http://127.0.0.1:9681
```

It compiles the **public** ALRI GROUP repositories listed in `dev/public-repositories.json` into
`dev/corpus/*.arod` (two by default), starts a GitHub simulator (org listing, refs, raw bytes with
ETags) and the real worker pointed at it. Every other local checkout is served as a private
repository, so the worker's own visibility filter is exercised instead of bypassed: the demo never
invents public visibility. Repositories that have not committed their own
`alri-responsibility.arord` get a generated fixture under `dev/ownership/<repo>/`, parsed by the
real strict grammar, so the demo never edits third-party repositories.
Add names to `dev/public-repositories.json` or set `OPENDOCS_DEMO_PUBLIC=a,b` to widen it.
Nothing leaves the machine and no token is required.

Only the worker talks to the simulator: the portal keeps using `/arapi/opendocs/*`, exactly like
production. The simulator is reachable through a single explicit opt-in
(`OPENDOCS_ALLOW_LOCAL_SOURCE=1`) and only on `127.0.0.1`.

## Local demo (live organization)

`npm run demo:live` boots the same stack against the real `alrigroup` organization instead of the
simulator: worker on `:9680` in live mode (`api.github.com` + `raw.githubusercontent.com`) and Vite
on `:5173`. Every public repository listed by GitHub is read for real, its `alri-opendocs.arod`
digest is verified before parsing and the ownership record is enforced exactly as in production.
No simulation, no corpus, no local overrides.

```bash
OPENDOCS_GITHUB_TOKEN=... npm run demo:live
# portal        http://127.0.0.1:5173/
# index API     http://127.0.0.1:9680/arapi/opendocs/index.json
```

The token is optional for public repositories, but one sync costs two REST requests per
repository and the unauthenticated limit is 60 per hour. State lives in `dev/.state-live/`.

## Configuration & Usage

Without the demo, local development runs Vite on `:5173` and proxies `/arapi/opendocs` to the
worker on `:9680`:

```bash
npm run build:worker
OPENDOCS_GITHUB_TOKEN=... npm run start:worker
npm run dev
```

Worker environment (see `.env.template`):

| Variable | Default | Purpose |
| :--- | :--- | :--- |
| `OPENDOCS_GITHUB_TOKEN` | — | Fine-grained PAT, public repositories read-only. |
| `OPENDOCS_GITHUB_TOKEN_FILE` | `<data>/github-token` | Token file fallback used by ALRIOS (`0600`). |
| `OPENDOCS_ORG` | `alrigroup` | Organization scanned every cycle. |
| `OPENDOCS_SYNC_INTERVAL_MS` | `60000` | Polling interval (minimum 30 s). |
| `OPENDOCS_REQUIRE_OWNERSHIP` | `1` | Rejects manifests without a bound `alri-responsibility.arord`. Set `0` only during a migration window. |
| `OPENDOCS_PORT` | `9680` | Internal API port (bound to `127.0.0.1`). |
| `OPENDOCS_DATA_DIR` | `data` | Atomic index cache directory. |
| `OPENDOCS_MAX_REPOS` | `200` | Upper bound of repositories per sync. |

## Part of ALRIOS

Official reference link: https://github.com/alrigroup/alrios

---

## 🏢 Credits & Governance

- **Engineering & Architecture**: **[ALRI Development](https://alrigroup.com)** *(Software & Systems Division)*
- **Holding & Asset Management**: **[ALRI Group](https://alrigroup.com)** *(Holding Company)*
- **Licensing**: Open source under **[ARGLP]** (ALRI GROUP LICENSE PERMISSIVE), owned by ALRI Group.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://cdn.alrigroup.com/alridev_short-v-white.png">
    <source media="(prefers-color-scheme: light)" srcset="https://cdn.alrigroup.com/alridev_short-v-black.png">
    <img alt="ARD Seal" src="https://cdn.alrigroup.com/alridev_short-v-white.png" width="80">
  </picture><br>
  <sub>© 2026 ALRI Group and its affiliates. Engineered by ALRI Development.</sub>
</p>
