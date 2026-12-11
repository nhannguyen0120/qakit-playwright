# Stage 06 — Solution Architecture, Contracts & ADRs

> **Product:** `qakit` v0.2.0 Revamp
> **Upstream Inputs:** [04-uiux-design-spec.md](./04-uiux-design-spec.md), [05-ba-requirements.md](./05-ba-requirements.md)
> **Architecture Guardrails:** Strict 3-Layer Separation (`core` / `studio` / `test-asset`), Playwright-Native Core, Zero-Build Studio, Read-Only DB Safety, Clean-Room OSS (`AGENTS.md`).

---

## 1. Impact & Boundary Map (`graphify` Blast-Radius Analysis)

### Affected Packages & Files
| Package / Dir | Files Modified / Created | Layer | Blast Radius |
| :--- | :--- | :---: | :--- |
| **`packages/studio`** | `src/ui/styles.ts` (NEW), `src/ui/markup.ts` (NEW), `src/ui/client.ts` (NEW), `src/ui.ts` (MODIFIED — thin composer), `src/server.ts` (MODIFIED — `GET /api/health` + CSP/Referrer-Policy headers) | Layer 2 (`studio`) | Self-contained inside `@qakit/studio`; public exports `startStudioServer` & `renderStudioHtml` unchanged. |
| **`packages/core`** | `test/locator-and-parallel.test.ts` (MODIFIED — explicit 20s timeout on browser test), `test/p0-p1-features.test.ts` (MODIFIED — explicit 20s timeout on browser test) | Layer 1 (`core` tests only) | Zero runtime API changes in `@qakit/core`. |
| **`docs/`** | `docs/index.html` (NEW), `docs/robots.txt` (NEW), `docs/sitemap.xml` (NEW) | Public OSS Docs / SEO | Zero runtime coupling to `core`, `studio`, `cli`, or `mcp`. |
| **`packages/studio/test`** | `test/studio-server.test.ts` (MODIFIED — tests for `/api/health`, CSP headers, revamped HTML markers), `test/dogfood-studio.test.ts` (MODIFIED — verify Run Options popover, Health strip, In-App modal, Markdown summary) | Verification | Expands regression coverage without weakening any existing assertions. |

### Boundary Rules Protected
1. **`@qakit/core` stays 100% headless:** Zero dependency on `@qakit/studio` or DOM code.
2. **`@qakit/studio` stays zero-build & Playwright-delegated:** All test execution, DB queries, YAML validation, and path checks remain delegated to `@qakit/core`.
3. **No new npm dependencies:** `packages/studio` and `packages/core` add **0** new external packages (honoring `ponytail` / minimal dependency surface).

---

## 2. System & Data Flow

```mermaid
flowchart LR
  Browser["Browser (Studio UI)<br/>styles.ts + markup.ts + client.ts"]
  Server["@qakit/studio HTTP Server<br/>(127.0.0.1 only, Host/Origin/CSP)"]
  Core["@qakit/core<br/>(Playwright Runners, AssetManager, SQL Guard, Redactor)"]
  FS["Workspace Files<br/>(tests/*.yaml, suites/*.json, data/*.ts)"]

  Browser -- "GET / (HTML + CSP)" --> Server
  Browser -- "GET /api/health" --> Server
  Browser -- "GET/POST/DELETE /api/* & SSE /api/run/stream" --> Server
  Server -- "getPlaywrightExecutablePath + listWorkspaceAssets" --> Core
  Server -- "resolveSafePath + runTest* + assertReadOnlySql" --> Core
  Core <--> FS
```

---

## 3. Explicit API & Module Contracts

### 3.1 New Endpoint: `GET /api/health`
- **Auth / Guard:** Subject to existing `isAllowedLocalRequest(req, actualPort)` (localhost `Host` + same-origin + `sec-fetch-site !== 'cross-site'`).
- **Response (`200 OK`, `application/json`, `cache-control: no-store`, `redactSecrets` applied):**
```ts
export interface StudioHealthResponse {
  status: "ok" | "degraded";
  nodeVersion: string; // e.g. "v22.x.x"
  playwrightChromiumInstalled: boolean;
  appsCount: number;
  dbConfiguredCount: number;
  assets: {
    tests: number;
    suites: number;
    dataFiles: number;
  };
}
```
- **Invariants:**
  - `status` is `"ok"` when `playwrightChromiumInstalled === true`, otherwise `"degraded"`.
  - Never returns `process.env`, raw `.env` contents, DB connection strings, or absolute host filesystem paths (e.g. `executablePath` is checked server-side via `fs.access` and reduced strictly to a boolean `playwrightChromiumInstalled`).
  - If `getPlaywrightExecutablePath("chromium")` throws or file is inaccessible, returns `playwrightChromiumInstalled: false` with `200 OK` (never `500`).

### 3.2 Security Response Headers on `GET /` (Studio HTML)
```http
Content-Type: text/html; charset=utf-8
X-Content-Type-Options: nosniff
Referrer-Policy: no-referrer
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'
```
*(Note: `'unsafe-inline'` for script/style is scoped strictly to the localhost single-file HTML shell; `default-src 'self'`, `connect-src 'self'`, `object-src 'none'`, `frame-ancestors 'self'` prevent external exfiltration and cross-origin framing.)*

### 3.3 Studio UI Module Contract (`packages/studio/src/ui/`)
- `src/ui/styles.ts` → `export function renderStudioStyles(): string`
- `src/ui/markup.ts` → `export function renderStudioBody(): string`
- `src/ui/client.ts` → `export function renderStudioClientScript(): string`
- `src/ui.ts` → `export function renderStudioHtml(): string` (composes `<!doctype html>...` from the three modules; public signature unchanged).

### 3.4 Backward-Compatible DOM Selector Contract
Must remain present and functional for `dogfood-studio.test.ts` and power users:
- `#global-app`, `#global-env`, `#global-browser` (directly visible in top command bar)
- `#btn-run-opts`, `#run-opts-popover`, `#global-run-mode`, `#global-trace-mode`, `#global-shot-mode`
- `[data-nav='dashboard' | 'testcase' | 'suite' | 'data' | 'database' | 'config' | 'recording' | 'report']`
- `#btn-tc-folder`, `#btn-tc-new`, `#btn-copy-mcp-stdio`, `#btn-copy-md-summary`, `#dialog-backdrop`

---

## 4. Security & NFR Threat Model

| Threat | Vector | Mitigation |
| :--- | :--- | :--- |
| **DOM XSS in Studio UI** | Malicious `<script>` or `<img onerror>` inside YAML test names, step params, folder names, DB rows, or error messages | Mandatory `escapeHtml()` on every interpolated string before `innerHTML`; zero `eval()` / `new Function()`; CSP restricts external script/connect origins. |
| **Sensitive Info Leakage via `/api/health`** | Exposing local filesystem paths, DB DSNs, or `.env` keys | Health endpoint returns ONLY counts, Node major/minor version, and boolean `playwrightChromiumInstalled`; passed through `redactSecrets()`. |
| **CSRF / DNS Rebinding to Localhost Studio** | Malicious external web page calling `http://127.0.0.1:4320/api/*` | Existing `isAllowedLocalRequest()` enforces strict `Host`, `Origin`, `Sec-Fetch-Site`, and JSON `Content-Type` checks on all routes including `/api/health`. |
| **Path Traversal via In-App Modal** | User enters `../../secret.yaml` in Create/Rename modal | Client validates non-empty input; server enforces `resolveSafePath()` inside workspace root on every file mutation. |

---

## 5. Architecture Decision Records (ADRs)

### ADR-01: Modularize Studio UI into Pure TypeScript Modules (`ui/styles.ts`, `ui/markup.ts`, `ui/client.ts`) Instead of Introducing React/Vite
- **Decision:** Split the 2,362-line `packages/studio/src/ui.ts` into 3 focused TypeScript modules compiled by existing `tsc` with zero new frontend build tools or npm packages.
- **Alternatives Considered:** Migrating `@qakit/studio` to React + Vite + Tailwind CSS.
- **Trade-offs & Consequences:**
  - *Pros:* Zero new dependencies (0 CVE surface expansion), instant `tsc` build (<2s), preserves single-package `qakit studio` startup with no separate asset build pipeline, satisfies `ponytail` (YAGNI) and NFR-02.
  - *Cons:* DOM rendering remains template-string based, requiring disciplined `escapeHtml()` hygiene (enforced by DEV review and Security Audit).

### ADR-02: Ship Static Zero-Dependency Showcase (`docs/index.html`) for SEO & Organic Discovery
- **Decision:** Create a standalone, semantic HTML5 + critical-CSS page at `docs/index.html` with `robots.txt`, `sitemap.xml`, and `SoftwareApplication` + `FAQPage` JSON-LD (ready for GitHub Pages with zero build step).
- **Alternatives Considered:** Adding Docusaurus/VitePress/Next.js to the monorepo.
- **Trade-offs & Consequences:**
  - *Pros:* Sub-second LCP, zero CLS, zero dependency bloat, immediate GitHub Pages compatibility, full control over Technical SEO and `unslop` visual craft.
  - *Cons:* Multi-page docs expansion later (v0.3+) may adopt a static generator if doc count grows beyond 5 pages.

---

## 6. Independent SA Subagent Cross-Review
- **Reviewer:** Independent `research` subagent (`SA Architecture Reviewer`, conversation `1539fd44-da51-4eb5-aa77-ee1369ed5b88`)
- **Verdict:** **`PASS`**
- **Verified:** Core exports (`getPlaywrightExecutablePath`, `listWorkspaceAssets`), 3-layer separation, zero new dependencies, same-origin iframe compatibility for Allure 3 and Trace Viewer.
- **Guardrails Applied:**
  1. Aligned `05-ba-requirements.md` `AC-02.1` to `status: "ok" | "degraded"`.
  2. CSP header strictly scoped to `GET /` only (never attached to `/trace-viewer/*` or `/allure-report/*`).
  3. `dbConfiguredCount` computed via `Object.values(runtime.config.apps).filter((cfg) => Boolean(cfg.db || cfg.createDbAdapter)).length`.
