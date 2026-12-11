# Stage 02 — PM Release Plan & Risk Register (`qakit` v0.2.0 Launch Readiness)

> **Initiative:** Execute all in-repo launch readiness milestones from `QAKit_Product_Growth_Roadmap.md`
> **Upstream Input:** [01-seo-competitors.md](./01-seo-competitors.md)

---

## Release Plan: `qakit` v0.2.0 — Public OSS Launch & Beta-Ready Release

- **Goal & Target Outcome:** Make `qakit` immediately verifiable, installable, understandable in <60 seconds, and ready for external beta testers, GitHub/npm discovery, and freelance/consulting case-study proof — with zero unverified claims and 0 Critical/High security findings.

### Vertical Milestones
1. **M1 — Product Hardening & P1 Regression Trend (`@qakit/core`, `@qakit/studio`)**
   - Add **Execution History & Regression Trend** card on Studio Dashboard (`client.ts`).
   - Harden `sql-guard.ts` to safely handle `\'` / `\\` escapes inside single-quoted SQL literals + add regression unit tests in `security.test.ts`.
   - Fix remaining accessibility polish (`tabindex="0"` + `role="button"` + `Enter`/`Space` on sidebar `.nav-item`, explicit `aria-label` on step icon buttons).
2. **M2 — v0.2.0 Release & npm Publish Readiness (`packages/*`, `CHANGELOG.md`)**
   - Sync version `0.2.0` across root + all 6 packages (`@qakit/core`, `@qakit/cli`, `@qakit/studio`, `@qakit/mcp`, `@qakit/db-postgres`, `@qakit/db-mysql`) + CLI/MCP version strings.
   - Add full OSS `package.json` metadata (`description`, `repository`, `homepage`, `bugs`, `keywords`, `engines`) + crisp per-package `README.md` for all 6 packages.
   - Verify `npm pack --dry-run` on all 6 packages (0 `.env`, credentials, or private files).
3. **M3 — Real Visual Proof (`docs/assets/*.png`)**
   - Run the real `multi-app-demo` suite inside a live local `qakit studio` instance and capture 4 crisp Playwright Chromium PNG screenshots: `studio-dashboard.png`, `studio-testcase.png`, `studio-report.png`, `studio-light-theme.png`.
4. **M4 — Complete Section 9 OSS Docs Suite, Revamped README & GitHub Templates**
   - Author `docs/verified-capabilities.md`, `docs/quickstart.md`, `docs/architecture.md`, `docs/mcp-setup.md`, `docs/troubleshooting.md`, `docs/migration-guide.md`, `docs/faq.md`, `docs/ci-github-actions.md`, `docs/use-cases/multi-layer-ui-api-db.md`, `docs/case-studies/multi-app-ecommerce-demo.md`, `BETA_TESTING.md`, `ROADMAP.md`.
   - Revamp `README.md` (with real screenshots), update `docs/index.html` (embed real screenshot with `width`/`height`), update `docs/README.vi.md`, and add `.github/ISSUE_TEMPLATE/*`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/DISCUSSION_TEMPLATE/beta-feedback.yml`.

---

## Risk Register

| Risk | Likelihood | Impact | Mitigation | Owner |
| :--- | :---: | :---: | :--- | :--- |
| **`sql-guard.ts` `\\` escape change breaks valid Windows-path SQL strings** | Low | High | Add explicit unit tests for both legitimate `SELECT 'C:\\data'` strings and adversarial `'a\' UNION DELETE...'` payloads. | SA / DEV |
| **Screenshots bloat git repo or look broken/empty** | Medium | Medium | Run demo suite first so Dashboard & Report show real data + trend bars; capture crisp 1280×800 PNGs cleanly under `docs/assets/`. | UI/UX / DEV |
| **Docs make unverified claims contradicting actual CLI/MCP** | Medium | High | Ground `docs/verified-capabilities.md`, `docs/mcp-setup.md`, and `README.md` strictly in verified `packages/cli/src/index.ts`, `packages/mcp/src/server.ts`, and live command outputs. | BA / QA |
| **`npm pack` leaks `.env`, `.qakit/`, or test artifacts** | Low | Critical | Verify `"files": ["dist", "README.md"]` in all 6 packages and run `npm pack --dry-run` on every package. | DEV / SEC |
