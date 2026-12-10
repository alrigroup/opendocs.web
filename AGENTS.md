# AGENTS.md — AI Agent Guidance & Repository Rules

> **Target Audience**: Autonomous AI Agents (Antigravity, Claude Code, Cursor, Copilot) & Engineers.
> **Repository**: `alrigroup/opendocs.web`
> **Visibility**: Public (ARGLP)
> **Asset Owner**: ALRI Group | **Engineering**: ALRI Development
> **License**: ARGLP

---

## 1. Project Mission & Identity

`opendocs.web` is the public documentation portal of ALRI GROUP. It renders the
`alri-opendocs.arod` manifests produced by `opendocs-compiler`, which are discovered and
indexed by `opendocs.worker` (shipped in `worker/` within this monorepo).

- **English only (`en-US`)**: every UI string, comment, commit message, error and document must
  be written in English. No Portuguese, no localized fallbacks.
- **Zero raw HTML**: rendering goes through typed React/Vue components only. `innerHTML`,
  `dangerouslySetInnerHTML`, `v-html`, `eval` and `new Function` are forbidden.
- **Backend-first delivery**: the browser only calls `/arapi/opendocs/*`. No component in `src/`
  may fetch GitHub, `raw.githubusercontent.com` or any third-party origin for documents.
- **Integrity before parsing**: a document is hashed with SHA-256 and compared against the
  trusted index digest before `JSON.parse` is ever called.
- Normative manifest contract: `worker/schema/arod.schema.json` (vendored from `opendocs-compiler`).
- Full architecture, threat model and API contracts: `DOCS.md`.

**This repository is public. Never reference private repositories, internal URLs, credentials or
private infrastructure in code, comments, tests, documentation or commit messages.**

---

## 2. Essential Commands

```bash
npm ci                 # install (lockfile is committed)
npm run check          # tsc for frontend + worker (must be zero errors)
npm test               # Vitest suite (must be 100% green)
npm run build          # frontend bundle -> dist/main.js + dist/main.css
npm run build:worker   # worker -> worker/dist/
npm run build:all      # rebuild.mjs: build + dist/main.arhtml + ARWE invariant checks
npm run dev            # Vite dev server (proxies /arapi/opendocs to :9680)
npm run demo           # offline stack: corpus + GitHub simulator + worker + Vite
npm run demo:live      # worker in live mode against github.com/alrigroup + Vite
npm run design:scan    # heuristic audit for landing-page tells (gradients, orbs, hype copy)
npm run demo:corpus    # recompile dev/corpus from real local documentation
```

CI gate: `npm run check` + `npm test` + `npm run build:worker` + `npm run build:all`.

---

## 3. Repository Layout

| Path | Purpose |
| :--- | :--- |
| `src/` | React shell, hooks, services, utils and the Vue documentation island. |
| `src/components/vue/` | Vue 3.5 `BlockStream.vue` + React bridge `BlockStreamHost.tsx`. |
| `worker/src/` | Sync engine, GitHub client, index + document stores, HTTP API. |
| `worker/schema/` | Vendored `arod.schema.json` + `divisions.json`. |
| `tests/` | Frontend unit tests (crypto, parser, client, index normalization). |
| `scripts/` | Repository tooling; `design-scan.mjs` audits the UI for template-style patterns. |
| `worker/tests/` | Sync engine, API routes, store, configuration and local-mode tests. |
| `dev/` | Offline demo: corpus builder, GitHub simulator and orchestrator. |
| `dist/` | Build output (git-ignored). |
| `data/` | Worker runtime cache (git-ignored). |
| `dev/corpus/`, `dev/.state/` | Demo artifacts (git-ignored). |

---

## 4. Invariants (never violate)

1. `src/services/opendocsClient.ts` must verify `sha256` with `constantTimeHexEqual` **before**
   calling `parseArodDocument`.
2. Document requests must match `/arapi/opendocs/docs/<division>/<repo>` (`DOC_ENDPOINT`);
   absolute or cross-origin endpoints are rejected before `fetch`.
3. Image sources must pass `isSafeImage`; links must pass `isSafeLink`.
4. Unknown block types are dropped silently; structurally broken documents fail closed with an
   `IntegrityError`.
5. The worker never fetches a repository whose `private` field is not exactly `false`.
6. The worker never logs the GitHub token (`redactContext`).
7. `dist/main.arhtml` must not contain inline `<script>` or `<style>` blocks.
8. `OPENDOCS_SYNC_INTERVAL_MS` defaults to `60000` and must stay `>= 30000`.
9. The served document must remain byte-identical to the manifest GitHub returned; never
   re-serialize it, or the client digest check breaks.
10. Local simulator access requires `OPENDOCS_ALLOW_LOCAL_SOURCE=1` and a loopback origin.
    Never weaken this to an environment variable alone.
11. `README.md`'s ownership line and `CODEOWNERS` are **generated** from
    `alri-responsibility.arord` by `opendocs-compiler ownership write`. Never hand-edit them, and
    never introduce a second writable copy of the same data.
12. Manifests must be `schema_version: "1.1.0"` and carry `source.ownership.sha256`. A repository
    without a bound ownership record is not indexed while `OPENDOCS_REQUIRE_OWNERSHIP=1`.
13. Credits may only render values from the digest-verified manifest or the worker index. Never
    fetch GitHub from the browser: contributors stay an outbound link.
14. `robots.txt` and `sitemap.xml` live in `public/`, never at the repository root. Vite copies
    them into `dist/`; ARWE only serves what is inside the packaged bundle.
15. Exports are generated in the browser. `fetchDocument` must keep the verified `Uint8Array` so
    the `.arod` download stays byte-identical; never rebuild it with `JSON.stringify`. No export
    may call a worker route, and no conversion may be moved server-side.
16. Fonts are self-hosted: exactly the WOFF2 files in `public/fonts/`, declared by `src/fonts.css`
    with their OFL license text. Never reintroduce Google Fonts, a font CDN or a preconnect; the
    page must make no third-party request.
17. The strict CSP is injected at build time by the Vite plugin, never hard-coded in `index.html`
    (Vite dev needs inline React Refresh). If a new origin is required, update `vite.config.ts` and
    `DOCS.md` together; do not widen `script-src` or `style-src`.
18. Search and export dialogs must use `src/hooks/useDialog.ts` (focus trap, Escape, scroll lock,
    focus restore) and the shell must stay `inert` while they are open. The skip link targeting
    `#main-content` is part of the contract. New top-level `public/` assets must also be added to
    ARWE's static section list (`core/arwe_builder.c`) and its content-type map
    (`core/arwe_server.c`).

---

## 5. Change Protocol

- Keep `worker/schema/*.json` byte-identical to `opendocs-compiler/schema/*.json`; update both
  in the same change whenever the manifest contract evolves.
- Add a test for every behavioral change in `tests/` or `worker/tests/`.
- Update `DOCS.md` (and `README.md` when user-facing behavior changes) in the same commit.
- Commit messages: Conventional Commits, English, imperative mood (`fix(worker): ...`).

---

## 6. Verification Checklist

Before declaring a task complete:

```bash
npm run check     # zero TypeScript errors
npm test          # all tests pass
npm run build:all # ARWE bundle checks pass
git status        # no unintended files (dist/, data/, node_modules/ ignored)
```
