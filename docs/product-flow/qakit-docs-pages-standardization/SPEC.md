# Tier 2 Spec — Standardize Docs & GitHub Pages (`docs/index.html`)

## Goal
Standardize all user-facing documentation (`docs/index.html`, `docs/ci-github-actions.md`, `docs/quickstart.md`, `docs/plugins.md`, `docs/verified-capabilities.md`) to reflect:
1. Published npm packages: **`qakit-pw`** (`npx qakit-pw init`, `npx qakit-pw studio`) and **`@qakit-pw/*`** (`core`, `studio`, `mcp`, `cli`, `mobile`, `perf`, `security`, `db-postgres`, `db-mysql`, `db-mssql`, `db-oracle`, `db-mongodb`).
2. Full **6-Pillar** coverage (Web UI + API, 7 Read-Only DBs, Mobile Appium 2, Core Web Vitals/k6/Lighthouse, Security Auth/Exposure/OWASP/Nuclei + SARIF 2.1.0).
3. GitHub Pages canonical URL (`https://nhannguyen0120.github.io/qakit-playwright/`) and embedded Studio UI screenshots (`assets/studio-dashboard.png`, `assets/studio-testcase-unified.png`, `assets/studio-locator-builder.png`, `assets/studio-config-domain.png`, `assets/studio-report.png`).

## Acceptance Criteria
- **AC-01:** Zero stale `npx qakit ` or `@qakit/` references in `docs/` (`*.md`, `*.html` excluding historical `docs/product-flow/`).
- **AC-02:** `docs/index.html` has valid semantic HTML, JSON-LD (`SoftwareApplication`, `FAQPage`), responsive layout, `npx qakit-pw` quickstart, 6-pillar & 7-DB comparison, and Studio screenshots with explicit `width`/`height` + `loading="lazy"`.
- **AC-03:** `pnpm lint` passes with 0 errors/warnings and `git push origin main` triggers `Deploy Docs to GitHub Pages`.
