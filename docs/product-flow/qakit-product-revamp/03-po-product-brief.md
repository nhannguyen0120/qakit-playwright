# Stage 03 — PO Product Brief, ICP, MoSCoW Scope & KPIs

> **Product:** `qakit` v0.2.0 Revamp
> **Upstream Inputs:** [01-seo-competitors.md](./01-seo-competitors.md), [02-pm-roadmap.md](./02-pm-roadmap.md)

---

## Product Brief: `qakit` — Local-First Playwright Testing Studio & AI-Agent Platform

### 1. Target Personas (ICP)
1. **Primary — QA Engineer / Manual-to-Automation Tester ("Lan"):** Works at a 10–150 person product company or software agency. Tests Web UI, REST APIs, and SQL databases daily. Wants a clean visual workbench (like Katalon) without paying enterprise seat/CI fees or fighting raw TypeScript boilerplate.
2. **Secondary — QA Lead / SDET ("Minh"):** Owns CI/CD test reliability and framework standards across multiple apps (e.g., Storefront + Admin Portal). Wants Git-versioned YAML + `$data` modules, deterministic Playwright execution, Allure 3 + Trace Viewer diagnostics, and safe read-only DB assertions.
3. **Tertiary — AI-Assisted Developer / Tech Lead ("Alex"):** Uses Cursor, Claude Code, or Antigravity. Wants coding agents to explore staging apps via MCP and commit deterministic regression YAML tests that run in CI at $0 LLM cost.

### 2. Problem Statement
QA teams today face a costly gap: commercial visual tools (Katalon, Testim, BugBug, Octomind) impose steep per-seat, CI-runner, and parallelization fees plus vendor lock-in, while raw Playwright requires expensive SDET coding effort and offers no unified visual authoring studio or read-only database workflow. Meanwhile, `qakit` v0.1.0 has a strong Playwright/MCP core, but its Studio UI (`ui.ts` monolith, 7 crammed header dropdowns, native `prompt()`/`confirm()` dialogs, generic dark-indigo styling, no onboarding quickstart, no public SEO showcase) creates first-impression friction that blocks real-world tester adoption.

### 3. Value Proposition (`unslop`-Checked)
> **Author Web UI, HTTP API, and read-only SQL tests visually or in Git-native YAML, run them deterministically on Playwright with Allure 3 and Trace Viewer, and connect AI agents over MCP — 100% local-first and Apache-2.0 free.**

---

## 4. Prioritized Scope (MoSCoW + RICE)

| Feature | MoSCoW | RICE Score | Rationale |
| :--- | :---: | :---: | :--- |
| **Studio UI/UX Revamp** (Clean Editorial Light + Refined Dark themes, decluttered topbar + Run Settings popover, icon-led sidebar, zero native `prompt()`/`confirm()`, 5-state UI across all 8 tabs) | **Must** | 92 | Directly eliminates the #1 adoption barrier discovered in the v0.1.0 codebase audit. |
| **Studio UI Modularization** (Split 2,362-line `ui.ts` into clean `ui/styles.ts`, `ui/markup.ts`, `ui/client.ts` + barrel `ui.ts`) | **Must** | 84 | Eliminates maintainability debt without changing `@qakit/studio`'s zero-build architecture. |
| **Dashboard Quickstart & Workspace Health (`/api/health`)** (Live Playwright/Node/Apps/DB readiness + 1-click Run Demo / Record / Connect MCP actions) | **Must** | 88 | Cuts Time-to-Value (TTV) for first-time testers from >5 minutes to <60 seconds. |
| **Test Authoring Ergonomics** (Live step validation badge in Test Case toolbar, 1-click Duplicate Step, 1-click Copy Markdown Failure Summary in Report tab) | **Must** | 80 | High-frequency daily tester loop upgrades + instant bug handoff to Jira/GitHub. |
| **Baseline Test Stability Fix** (Fix 5000ms Vitest timeout on Chromium-launching core tests) | **Must** | 95 | Guarantees 100% green deterministic `pnpm test` across all packages. |
| **Public Product Showcase & Technical SEO Page** (`docs/index.html` + `docs/robots.txt` + `docs/sitemap.xml`) | **Must** | 82 | Unlocks organic discovery ("open source Katalon alternative", "Playwright YAML studio") and fulfills SEO/GEO gate. |
| **Keyboard Shortcuts Reference & Enhanced `⌘K` Command Palette** (Includes Run Demo, Toggle Theme, Jump to MCP Config, Filter Actions) | **Should** | 68 | Accelerates power-user SDET workflows cleanly with minimal effort. |
| **Katalon / Robot Migration CLI Importer** | **Won't (v0.2)** | — | Deferred to v0.3 to keep v0.2 focused and crisp. |
| **Hosted Cloud Grid / Auth / Billing / Mobile Native Runner** | **Won't** | — | Explicitly violates `qakit`'s local-first Apache-2.0 differentiation wedge. |

---

## 5. Success Metrics (North Star & Guardrails)

- **North Star Metric:** **Time-to-First-Passing-Test (TTV) < 60 seconds** from launching `qakit studio` on a workspace.
- **Quality & Craft Guardrail KPIs:**
  1. **Test Reliability:** 100% pass rate on `pnpm lint` (0 errors, 0 warnings), `pnpm build`, `pnpm test`, and Studio dogfooding E2E.
  2. **UX Polish:** 0 native `window.prompt()`/`window.confirm()` calls remaining in Studio; 100% of 8 tabs implement `default / empty / loading / error / disabled` states; WCAG AA contrast (`>= 4.5:1`) in both Light and Dark themes.
  3. **Security Hygiene:** 0 confirmed Critical/High vulnerabilities; strict CSP & localhost/origin guards; 0 High/Critical dependency CVEs.
  4. **SEO Readiness:** 100% pass on `seo-growth` Technical SEO checklist (`<title>`, `<meta description>`, OG/Twitter, single `H1`, valid `SoftwareApplication` + `FAQPage` JSON-LD).

---

## 6. Open Assumptions to Validate in Downstream Stages
1. Keeping `#global-browser`, `[data-nav='...']`, `#btn-tc-folder`, `#btn-copy-mcp-stdio` intact (or cleanly accessible) guarantees 100% compatibility with existing `dogfood-studio.test.ts` while upgrading the UX.
2. Splitting `ui.ts` into clean TypeScript modules (`packages/studio/src/ui/styles.ts`, `markup.ts`, `client.ts`) compiles via existing `tsc -p tsconfig.json` with zero new frontend build tools or npm dependencies (honoring `ponytail` / YAGNI and minimal dependencies).
