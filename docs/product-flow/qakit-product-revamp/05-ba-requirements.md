# Stage 05 — Business Analyst Requirements Specification (SRS)

> **Product:** `qakit` v0.2.0 Revamp
> **Upstream Inputs:** [03-po-product-brief.md](./03-po-product-brief.md), [04-uiux-design-spec.md](./04-uiux-design-spec.md)

---

## 1. Domain Glossary & Business Rules

- **Test Asset (`.yaml`):** Declarative YAML file containing either a single test case (`steps`) or multiple test cases (`cases[]`) bound to one target `app` and optional `$data` module.
- **Workspace Health Snapshot (`/api/health`):** Read-only diagnostic summary of the active `qakit` workspace: Node.js version, Playwright browser binary availability (`chromium`), configured apps count, read-only DB count, and asset counts (`tests`, `suites`, `dataFiles`). Must NEVER leak secret values or environment variable contents.
- **Run Options:** Execution settings (`browserType`, `runMode`, `traceMode`, `screenshotEveryStep`) applied to any test, folder, or suite run triggered from Studio.
- **In-App Dialog:** Non-blocking accessible modal (`role="dialog"`) used for all create, rename/move, and destructive delete confirmations — replacing native browser `window.prompt()` and `window.confirm()`.
- **Failure Summary (Markdown):** Deterministic, secret-redacted Markdown snippet generated from a selected run report for pasting into Jira, GitHub Issues, or Slack.

---

## 2. User Flow & State Transitions

```mermaid
stateDiagram-v2
    [*] --> StudioLoaded: GET /api/meta + /api/files + /api/health
    StudioLoaded --> Dashboard: Default Landing
    Dashboard --> RunningTest: Click "Run Demo Suite" or Run Test
    Dashboard --> TestCaseEditor: Select / Create YAML via In-App Modal
    TestCaseEditor --> Validating: Edit step params
    Validating --> Saving: Ctrl+S or Click Save YAML
    Saving --> RunningTest: Click Run Test / Run Case
    RunningTest --> ReportView: SSE Stream -> Complete
    ReportView --> BugHandoff: Copy Markdown Summary / Open Allure 3 / Trace Viewer
```

---

## 3. Functional Requirements & Gherkin Acceptance Criteria

### FR-01 — Studio UI Modularization & Revamped Design System
- *Story:* As a QA engineer, I want a clean, readable, themeable Studio interface with zero native `prompt()`/`confirm()` popups, so that I can author tests comfortably without visual clutter or jarring browser dialogs.
- **AC-01.1 (Theme & Visual Hierarchy):**
  - *Given* I open `qakit studio` in a browser
  - *When* the page finishes loading
  - *Then* the default theme is `graphite` (or my saved `localStorage` preference among `graphite`, `light`, `tokyo`, `dracula`), the sidebar displays grouped icon-led navigation without numbered prefixes, and `#global-app`, `#global-env`, `#global-browser`, and `#btn-run-opts` are visible in the top command bar.
- **AC-01.2 (Run Options Popover):**
  - *Given* I am on any Studio tab
  - *When* I click `#btn-run-opts`
  - *Then* the Run Options popover opens showing `#global-run-mode`, `#global-trace-mode`, and `#global-shot-mode`, and updating any option updates the summary pill label immediately and closes cleanly on `Escape` or outside click.
- **AC-01.3 (Zero Native Blocking Dialogs):**
  - *Given* I click `+ Folder`, `+ YAML`, `Rename/Move`, or `Delete` in Studio
  - *When* the action triggers
  - *Then* an accessible in-app modal (`#dialog-backdrop`, `role="dialog"`) opens instead of `window.prompt()` or `window.confirm()`, validates non-empty input inline, and supports `Enter` to confirm and `Escape` to cancel.

### FR-02 — Workspace Health Endpoint (`GET /api/health`) & Dashboard Quickstart
- *Story:* As a first-time tester opening Studio, I want to immediately see if Playwright, apps, and databases are ready and launch a demo run or recording in 1 click, so that I reach my first passing test in under 60 seconds.
- **AC-02.1 (Health API Contract):**
  - *Given* the Studio server is running on localhost
  - *When* a client sends `GET /api/health` with a valid localhost `Host` header
  - *Then* the server responds `200 OK` JSON containing `{ status: "ok" | "degraded", nodeVersion, playwrightChromiumInstalled: boolean, appsCount, dbConfiguredCount, assets: { tests, suites, dataFiles } }` (`"degraded"` when `playwrightChromiumInstalled === false`) with zero secrets or raw `.env` values.
- **AC-02.2 (Dashboard Quickstart & Health Strip):**
  - *Given* I open the Dashboard tab
  - *When* `/api/health` and `/api/dashboard` resolve
  - *Then* the Dashboard renders the Workspace Health strip (Playwright status, Node version, apps/assets counts) and a Quickstart strip with 1-click buttons for `Run First Suite` (or `Create Test` if empty), `Record Flow`, and `Connect AI Agent (MCP)`.

### FR-03 — Test Case Authoring Ergonomics (Live Validation, Duplicate Step, `Ctrl+S`)
- *Story:* As a QA tester editing multi-case YAML tests visually, I want immediate validation feedback, 1-click step duplication, and `Ctrl+S` saving, so that I catch missing required fields before running tests.
- **AC-03.1 (Live Validation Pill):**
  - *Given* I have a YAML test asset open in Visual Builder mode
  - *When* all required action parameters are filled
  - *Then* the toolbar displays a green validation badge (`Valid · N steps`); if any required parameter is empty, it displays an amber badge (`N missing required`) indicating the count of missing fields.
- **AC-03.2 (Duplicate Step & Keyboard Save):**
  - *Given* a test case has at least one step in Visual Builder
  - *When* I click the `Dup` button on step #1
  - *Then* a deep-cloned copy of step #1 is inserted immediately at index 1 and `tcDirty` is marked true; pressing `Ctrl+S` (or `Cmd+S`) saves the active asset to disk and shows a confirmation toast.

### FR-04 — Report Markdown Failure Summary Export
- *Story:* As a tester triaging a failed test run, I want to copy a structured Markdown summary in 1 click, so that I can paste reproducible bug evidence straight into Jira or GitHub Issues.
- **AC-04.1 (Copy Markdown Summary):**
  - *Given* I am viewing a run report in the Reports tab
  - *When* I click `#btn-copy-md-summary`
  - *Then* a formatted Markdown summary (containing run name, status, duration, pass/fail counts, and any failed step names + error messages) is copied to the clipboard (with safe fallback) and a toast confirms the copy.

### FR-05 — Core Test Suite Stability (Zero Flaky Browser Timeouts)
- *Story:* As a maintainer or contributor running `pnpm test`, I want all unit and Playwright integration tests across all packages to pass deterministically without 5000ms Chromium startup timeouts.
- **AC-05.1 (Deterministic Full Workspace Test Run):**
  - *Given* a clean build of the workspace (`pnpm build`)
  - *When* I execute `pnpm test`
  - *Then* 100% of test suites across `core`, `cli`, `mcp`, `studio`, `db-postgres`, and `db-mysql` pass with zero timeouts and zero weakened assertions.

### FR-06 — Public Product Showcase & Technical SEO (`docs/index.html`)
- *Story:* As a QA Lead evaluating open-source Playwright/Katalon alternatives via search, I want a fast, clear product page explaining `qakit`, comparing it honestly against competitors, and giving a 60-second quickstart.
- **AC-06.1 (Technical SEO & Structured Data):**
  - *Given* `docs/index.html` is loaded or parsed
  - *Then* it contains a unique `<title>` (`50–60 chars`), `<meta name="description">` (`140–155 chars`), canonical link, Open Graph & Twitter tags, exactly **one `<h1>`**, semantic landmarks (`<header>`, `<nav>`, `<main>`, `<footer>`), valid `SoftwareApplication` and `FAQPage` JSON-LD scripts, and accompanying `docs/robots.txt` and `docs/sitemap.xml`.
- **AC-06.2 (Content & Unslop Compliance):**
  - *Given* a user reads `docs/index.html`
  - *Then* it displays a 3-command runnable Quickstart, an honest 5-competitor comparison table, and passes `unslop` with zero banned AI clichés or emoji icons.

---

## 4. Non-Functional Requirements (NFR)

- **NFR-01 (Security & XSS Prevention):** All dynamic text rendered in Studio HTML MUST be escaped via `escapeHtml()`. Studio HTTP responses MUST include `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, and existing localhost `Host`/`Origin` enforcement. `/api/health` MUST NOT expose secrets, absolute host home paths, or `.env` values.
- **NFR-02 (Zero-Build Dependency Discipline):** `@qakit/studio` MUST NOT add heavy frontend build toolchains (Webpack/Vite/React) or new npm runtime dependencies — keeping `packages/studio` lightweight and compiling strictly via `tsc`.
- **NFR-03 (Accessibility):** WCAG AA contrast (`>= 4.5:1`), `:focus-visible` rings, `role="dialog"` + `aria-modal="true"` on all modals, keyboard navigation (`Ctrl+K`, `Ctrl+S`, `Escape`).
- **NFR-04 (Backward Compatibility):** Existing Studio API routes, `renderStudioHtml()` export, and dogfooding E2E selectors (`#global-browser`, `[data-nav='testcase']`, `#btn-tc-folder`, `#btn-copy-mcp-stdio`) MUST continue to function seamlessly.

---

## 5. Edge-Case Matrix

| Scenario | Input / Trigger | Expected System Behavior | User Feedback |
| :--- | :--- | :--- | :--- |
| **Blank path in Create Folder / YAML modal** | User submits empty input in `#dialog-backdrop` | Prevent API call; keep modal open; focus input | Inline red error: `"Path is required."` |
| **Path traversal attempt in Create / Move** | `../../etc/passwd` | Backend `resolveSafePath()` rejects with `400` | Error banner with clear message; no filesystem change |
| **XSS payload in Test Case name or DB cell** | `<img src=x onerror=alert(1)>` | Escaped via `escapeHtml()` before DOM insertion | Literal text rendered safely; zero script execution |
| **No suites exist when clicking Dashboard Quickstart** | Empty `tests/` and `suites/` workspace | Quickstart button switches to `"Create First Test"` / navigates to Test Cases | Guided empty-state card with 1-click `+ YAML` CTA |
| **Clipboard API unavailable in non-secure/headless context** | Click `Copy Failure Summary` without `navigator.clipboard` | Fallback to temporary `<textarea>` `execCommand('copy')` or show copyable modal | Toast confirms copy or shows fallback |
| **Chromium binary missing on host** | `GET /api/health` check | Returns `playwrightChromiumInstalled: false` (does not throw 500) | Amber health pill: `"Chromium missing — run npx playwright install chromium"` |
