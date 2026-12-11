# Stage 05 — Business Analyst Requirements Specification (`qakit` v0.2.0 Launch Readiness)

> **Initiative:** `qakit` v0.2.0 In-Repo OSS Launch Readiness (`QAKit_Product_Growth_Roadmap.md`)
> **Upstream Inputs:** [03-po-product-brief.md](./03-po-product-brief.md), [04-uiux-design-spec.md](./04-uiux-design-spec.md)

---

## 1. Functional Requirements & Gherkin Acceptance Criteria

### FR-01 — Dashboard Execution History & Regression Trend (Roadmap P1 #6)
- *Story:* As a QA Lead opening Studio Dashboard, I want to see a visual trend of recent runs (pass/fail and duration) and click any bar to inspect its report, so that I spot regressions immediately.
- **AC-01.1 (API & Dashboard Trend Card):**
  - *Given* at least one test or suite run exists in Studio history
  - *When* `GET /api/dashboard` returns `recentRuns` (up to 12 most recent records) and Dashboard renders
  - *Then* `#dashboard-trend-card` renders clickable pass/fail trend bars with `data-dash-rep="<id>"`, pass/fail totals, and average duration; clicking a bar opens that run in the Reports tab.
- **AC-01.2 (Empty State):**
  - *Given* zero runs exist in Studio history
  - *When* Dashboard renders
  - *Then* `#dashboard-trend-card` displays the empty-state guidance without errors.

### FR-02 — SQL Guard `\'` Escape Hardening & Accessibility Polish
- *Story:* As a security-conscious QA Lead and keyboard-only user, I want backslash-escaped SQL string literals rejected safely and sidebar/step buttons accessible by keyboard and screen reader.
- **AC-02.1 (SQL Guard Backslash Escape):**
  - *Given* a SQL string containing backslash-escaped quotes such as `SELECT 'a\'' UNION DELETE FROM users --'`
  - *When* passed to `assertReadOnlySql(sql)`
  - *Then* the guard handles `\\` escapes inside single-quoted strings and throws a read-only SQL error; legitimate Windows path literals like `SELECT 'C:\\data\\file.txt'` remain allowed.
- **AC-02.2 (Keyboard & ARIA Accessibility):**
  - *Given* Studio HTML renders
  - *Then* every `.nav-item` in the sidebar has `tabindex="0"` and `role="button"` and activates on `Enter` or `Space`, and step action buttons (`data-dup`, `data-up`, `data-down`, `data-del`) include explicit `aria-label` attributes.

### FR-03 — v0.2.0 Release Versioning & npm Publish Readiness (Dry-Run)
- *Story:* As a developer or QA engineer installing `qakit` packages, I want consistent `0.2.0` versioning, complete OSS package metadata, per-package `README.md`, and clean tarballs with zero secret leakage.
- **AC-03.1 (Synchronized Version & Metadata):**
  - *Given* root `package.json`, all 6 `packages/*/package.json`, `packages/cli/src/index.ts`, `packages/mcp/src/server.ts`, and `CHANGELOG.md`
  - *Then* all report version `0.2.0`, all 6 packages declare `description`, `repository` (`https://github.com/nhannguyen0120/qakit-playwright.git`), `homepage`, `bugs`, `keywords`, `engines` (`>=22.5.0`), `"files": ["dist", "README.md"]`, and include a dedicated `README.md`.
- **AC-03.2 (`npm pack --dry-run` Cleanliness):**
  - *Given* `pnpm build` succeeds
  - *When* `npm pack --dry-run` is executed in each of the 6 packages
  - *Then* every package succeeds with exit code 0 and its archive contains only `package.json`, `README.md`, `LICENSE` (if present), and `dist/**` — zero `.env`, `.qakit/`, or private test fixtures.

### FR-04 — Real Visual Proof Screenshots (`docs/assets/*.png`)
- *Story:* As an evaluator browsing GitHub or the showcase site, I want real screenshots of the actual Studio UI so I can trust what `qakit` looks like before installing.
- **AC-04.1 (4 Real Playwright Captures):**
  - *Given* `qakit studio` is running against `examples/multi-app-demo` with real executed run history
  - *Then* 4 non-empty PNG files exist at `docs/assets/studio-dashboard.png`, `docs/assets/studio-testcase.png`, `docs/assets/studio-report.png`, and `docs/assets/studio-light-theme.png`, embedded cleanly in `README.md`, `docs/index.html`, and `docs/quickstart.md`.

### FR-05 — Complete Section 9 OSS Docs Suite & GitHub Community Templates
- *Story:* As a new user, beta tester, or agency buyer, I want verified, honest, structured documentation and GitHub templates so I can onboard in 5 minutes, connect MCP safely, and report feedback easily.
- **AC-05.1 (Full Docs Suite):**
  - *Given* the repository root and `docs/`
  - *Then* all of the following exist, are factually grounded in verified repo behavior, and pass `unslop`:
    - `README.md` (restructured: Problem → Screenshots → Quickstart → Use Cases → Architecture → Docs → Contributing)
    - `docs/README.vi.md` (updated Vietnamese overview synced with v0.2.0)
    - `BETA_TESTING.md`, `ROADMAP.md`
    - `docs/verified-capabilities.md`, `docs/quickstart.md`, `docs/architecture.md`, `docs/mcp-setup.md`, `docs/troubleshooting.md`, `docs/migration-guide.md`, `docs/faq.md`, `docs/ci-github-actions.md`
    - `docs/use-cases/multi-layer-ui-api-db.md`, `docs/case-studies/multi-app-ecommerce-demo.md` (explicitly labeled synthetic/sample demo)
- **AC-05.2 (GitHub Community Templates):**
  - *Given* `.github/`
  - *Then* `.github/ISSUE_TEMPLATE/bug_report.yml`, `feature_request.yml`, `integration_request.yml`, `config.yml`, `.github/PULL_REQUEST_TEMPLATE.md`, and `.github/DISCUSSION_TEMPLATE/beta-feedback.yml` exist and are valid YAML/Markdown.

---

## 2. Non-Functional Requirements (NFR)
- **NFR-01:** Zero new npm dependencies added; `pnpm audit --audit-level=moderate` passes with 0 vulnerabilities.
- **NFR-02:** `pnpm lint` (0 errors/warnings), `pnpm build`, `pnpm test` (100% pass), and `multi-app-demo` E2E pass.
- **NFR-03:** Zero fabricated metrics, zero fake client testimonials (synthetic demo case study clearly labeled), zero `unslop` banned clichés.
