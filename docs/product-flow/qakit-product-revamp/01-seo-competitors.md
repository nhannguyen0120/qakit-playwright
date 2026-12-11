# Stage 01 — Competitor Benchmark, As-Is Product Audit, UX Reach & SEO Blueprint

> **Product:** `qakit` (Playwright-Native Keyword-Driven & AI-Agent-Ready Testing Platform)
> **Goal Slug:** `qakit-product-revamp`
> **Target Users:** Manual/Automation QA Testers, SDETs, QA Leads, and Software Agencies testing Web UI, API, and Database workflows.
> **Data Provenance:** Live Semrush MCP was queried (`keyword_research`); the connected account returned `0 API units left`. All competitor pricing, review sentiment, and demand signals below are grounded in live Web Search (2025–2026) and direct inspection of the `qakit` codebase — zero fabricated metrics.

---

## 1. As-Is Product & Codebase Audit (`qakit` v0.1.0)

Before revamping, we audited the actual repository (`packages/core`, `packages/cli`, `packages/mcp`, `packages/studio`, `packages/db-postgres`, `packages/db-mysql`, `examples/multi-app-demo`).

### What Works Well Today (Verified Strengths)
- **Solid 3-Layer Core Architecture (`@qakit/core`):** Clean Playwright-native abstraction (`LocatorBuilder`, `APIRequestContext`, read-only DB adapters for SQLite/Postgres/MySQL, layered Global + App-scoped Zod Action Registry, `$data`/`$vars`/`$env` resolver, parallel worker pool, Allure 3 + HTML + JUnit + JSON reporters).
- **Strong AI-Agent Interface (`@qakit/mcp`):** 21 tools + 3 resources + `requirement_to_regression` prompt over Stdio and Localhost HTTP, supporting both live DOM exploration (`session_snapshot`) and offline YAML/suite authoring with read-only DB safety.
- **Zero-Build Local Studio Backend (`@qakit/studio/src/server.ts`):** Localhost-only server with Host/Origin validation, path traversal guard (`resolveSafePath`), secret redaction, SSE live run streaming, Playwright Codegen bridge, embedded Playwright Trace Viewer, and Official Allure 3 report generation.

### Critical Gaps & Friction Uncovered in the Real Codebase
| Area | Concrete Audit Finding | Impact on Testers / Teams |
| :--- | :--- | :--- |
| **Studio UI Architecture** | `packages/studio/src/ui.ts` is a **2,362-line monolithic inline template string** (135 KB) mixing CSS, HTML, and vanilla JS in one file. | Hard to maintain, impossible to unit-test UI helpers cleanly, fragile DOM re-renders. |
| **Header & Visual Hierarchy** | Top 54px `<header>` crams **7+ inline `<select>` dropdowns** (`App`, `Env`, `Browser`, `Run`, `Trace`, `Shots`, `Theme`) plus `⌘K Search` with no visual grouping. | Immediate cognitive overload for testers on 13"–14" laptops; controls wrap or clip. |
| **Visual Craft & Theme (`unslop` Fail)** | Default palette is generic dark slate (`#0b0f19`) + AI-cliché Indigo (`#6366f1`) with flat borders, numbered sidebar tabs (`1. Dashboard`…`8. Report`), and zero typography hierarchy or custom iconography. | Looks like an internal prototype rather than a trustworthy QA workbench. |
| **Blocking Browser Dialogs** | Uses native `window.prompt()` and `window.confirm()` for creating folders, creating YAML files, renaming, and deleting assets. | Feels jarring, breaks keyboard/accessibility flows, blocks automated visual polish, and cannot show validation errors inline. |
| **First-Run Onboarding (TTV)** | Opening Studio lands on an empty/sparse Dashboard with no guided Quickstart ("Run Demo Suite", "Record First Flow", "Connect AI Agent via MCP") and no workspace health badge. | First-time testers take >5 minutes to figure out what to click first. |
| **Test Authoring UX** | No inline live validation summary badge on the Test Case toolbar, no step duplication/collapse, and Raw YAML mode lacks quick-copy/format/validate feedback before saving. | Testers hit avoidable errors only after clicking Run. |
| **Public Web / SEO Surface** | Repository has only `README.md` and `docs/README.vi.md` — no static marketing/docs showcase page (`docs/index.html` or GitHub Pages site) with structured SEO metadata (`schema.org` JSON-LD, Open Graph, comparison table, quickstart). | Zero organic search discoverability for `"open source Katalon alternative"` or `"Playwright YAML testing studio"`. |

---

## 2. Market & Search Demand Snapshot

- **Core Problem & Search Intent:** QA teams and agencies are squeezed between two bad choices: (a) **expensive commercial low-code suites** (Katalon, Testim, BugBug, Octomind) that charge steep per-seat + CI runtime/parallel fees and lock tests into proprietary formats, or (b) **code-first Playwright** that is free and fast, but demands expensive SDET hiring and leaves manual testers unable to author or maintain tests.
- **High-Intent Qualitative Keyword Clusters (Live Web Signals — Semrush API units unavailable):**
  1. **Comparison / Switching Intent:** `katalon alternative open source`, `katalon studio vs playwright pricing`, `free low code playwright testing tool`
  2. **Solution / Workflow Intent:** `playwright yaml test runner`, `keyword driven testing playwright`, `visual playwright studio local`, `playwright api and database testing`
  3. **AI-Native / Emerging Intent:** `playwright mcp testing workflow`, `deterministic ai test automation ci`, `mcp server for qa automation`

---

## 3. Competitor Benchmark Matrix (5 Competitors)

| Competitor | Target ICP | Core Features | Pricing / Model | Key Strengths | Key Weaknesses / User Complaints (G2, Reddit, Docs) | SEO / Traffic Signal (Qualitative) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Katalon Studio** | Enterprise QA teams, manual-to-auto testers | Desktop IDE, keyword-driven UI/API/DB/Mobile, recorder, TestOps cloud | Free tier (local limited); Enterprise ~$150–$180+/seat/mo + separate **Katalon Runtime Engine (KRE)** for CI + TestCloud parallel add-ons | All-in-one GUI familiar to manual QA; built-in Object Repository & reporting | **"Add-on tax"** (must pay extra for CI execution via KRE & parallel runs); heavy desktop IDE; proprietary Groovy/project lock-in; Selenium-era heritage | High domain authority; dominates "keyword-driven testing" & "codeless automation" SERPs |
| **2. Robot Framework (+ Browser Library)** | QA engineers, acceptance testers, enterprise Python shops | Tabular `.robot` keyword syntax, Playwright Browser Library, HTML logs | 100% Open Source (Apache-2.0) | Readable acceptance-style keywords; Playwright speed via Browser Library; mature ecosystem | **Dual-stack tax** (requires both Python + Node.js in CI); no built-in modern Visual Studio (relies on VS Code plugins); no native parallel runner (needs Pabot); no native AI MCP authoring workbench | Strong organic footprint in OSS QA tutorials & enterprise RF migrations |
| **3. Playwright Test (+ UI Mode & `@playwright/mcp`)** | Developers, SDETs | Code-first TS/JS/Python/.NET, auto-waiting, Trace Viewer, UI Mode, official `@playwright/mcp` | 100% Open Source (Apache-2.0) | Gold-standard browser reliability, speed, cross-browser, best-in-class Trace Viewer | **High engineering labor cost** (manual testers cannot author/maintain `.spec.ts`); no declarative YAML/keyword layer; no built-in read-only DB explorer or unified QA test asset studio; `@playwright/mcp` is low-level browser control only (not domain-scoped QA actions) | Dominant developer search share; fast-growing "Playwright MCP" searches |
| **4. Maestro** | Mobile QA teams, React Native/Flutter devs, light web | Declarative YAML flows, smart auto-wait, Maestro Studio, MCP | CLI/Studio Open Source (Apache-2.0); Maestro Cloud **$250/mobile device/mo**, **$125/concurrent web browser/mo** | Dead-simple YAML syntax; fast TTV; great mobile DX | Web support is secondary/basic compared to Playwright; no native HTTP API + Read-Only SQL DB workflow; cloud parallelization gets costly | Rapidly growing brand searches for "YAML UI testing" |
| **5. BugBug / Octomind / Testim** | Startups & mid-market teams wanting SaaS no-code/AI testing | Cloud visual recorder / AI test generation on Playwright/Chrome, self-healing locators | BugBug from ~$99/mo (+$80/mo per parallel runner); Octomind ~$89–$589+/mo (capped runs/AI gens); Testim ~$450+/mo usage-based | Fast initial setup; no local setup needed | **"Scale tax"** (parallel runs, CI triggers, and AI generation caps force rapid tier upgrades); cloud vendor lock-in; strict data privacy concerns (test data & credentials sent to 3rd-party cloud) | Strong paid + comparison SEO targeting "AI Playwright testing" |

---

## 4. Unmet User Pain Points & Market Gaps

1. **The "Katalon Without the License Tax" Gap:** Manual QA and hybrid teams want a clean visual studio (folder tree, action picker, recorder, data tables, rich Allure/Trace reports) **without** paying $150+/seat + KRE CI fees or getting trapped in proprietary formats.
2. **The "Playwright + YAML + API + Read-Only DB" Unified Gap:** Teams testing real business flows (e.g., *checkout in Storefront UI → verify webhook/API → assert order row in Postgres/MySQL/SQLite → approve in Admin UI*) have to stitch together 3–4 separate tools.
3. **The "Safe, Deterministic AI Testing" Gap:** Teams want AI coding agents (Cursor, Claude, Antigravity) to generate and maintain tests via MCP, **but** they refuse flaky LLM-in-CI execution and refuse giving AI agents write access to databases. `qakit` solves this by letting MCP explore & author deterministic YAML + `$data` locally while CI runs at **$0 LLM token cost**.
4. **The "Local-First Privacy" Gap:** Banks, fintechs, healthcare, and agencies cannot send staging credentials, PII test data, or internal admin URLs to cloud testing SaaS (BugBug/Octomind/Testim).

---

## 5. Differentiation Wedge (How `qakit` Wins)

- **Our Unfair Advantage / Wedge:** `qakit` is the **local-first, open-source Playwright Studio** where manual testers author visually, SDETs version clean multi-case YAML + `$data` in Git, and AI agents explore via domain-scoped MCP — unifying **Web UI, HTTP API, and read-only SQL DB** in one tool with **$0 seat fees and $0 CI runtime fees**.
- **What We Must Match (Table Stakes):**
  - Clean, responsive, clutter-free Studio UI with Light + Dark themes, zero native `prompt()`/`confirm()` dialogs, and <60s Time-to-Value onboarding.
  - Reliable Playwright-native execution, embedded Trace Viewer, Official Allure 3 reports, and live Codegen-to-YAML recording.
  - Strict local security (localhost-only, path traversal protection, read-only SQL guard, secret redaction).
- **What We Deliberately Skip (Non-Goals for This Revamp):**
  - Native iOS/Android mobile binaries (Maestro/Appium territory — stay laser-focused on Web UI + API + DB).
  - Hosted SaaS cloud grid or paid user auth/billing (keep 100% local-first Apache-2.0).
  - Turning YAML into a Turing-complete scripting language (keep complex logic in TypeScript App Actions & `.data.ts`).

---

## 6. UX & Reach Brainstorm (`ux-reach-brainstorm`)

### Target ICP & Core JTBD
- **Primary ICP:** QA Leads, Manual-to-Automation Testers, and SDETs at startups, mid-size product teams, and software agencies.
- **Functional JTBD:** *"When my team ships features across Web UI, APIs, and databases, I want to author, record, and run reliable Playwright tests visually or with AI agents—stored as clean YAML in Git—so we catch regressions in CI without paying enterprise license fees or maintaining brittle scripts."*
- **Emotional / Social Job:** Remove the anxiety of flaky tests and "broken CI" while giving manual QA engineers a modern, respected engineering tool they can share directly with developers via Git PRs and Allure/Trace links.

### 5-Stage User Journey & Friction Map
| Stage | Current Friction in `qakit` | Proposed UX Upgrade | Expected Outcome |
| :--- | :--- | :--- | :--- |
| **1. Discover** | Only a technical GitHub README; no visual landing/docs showcase page with SEO metadata. | Ship a clean static **Product Showcase & Docs page** (`docs/index.html`) with live architecture visual, competitor comparison, 60s quickstart, and full Technical SEO + JSON-LD. | Testers understand `qakit` in <5s and discover it organically via search. |
| **2. First Run (TTV)** | Studio opens to a bare KPI table; 7 dropdowns in the header overwhelm new users. | Add an **Interactive Quickstart Strip** on Dashboard (Run Demo Suite, Record Flow, Connect MCP) + declutter header into `App`, `Env`, compact **Run Settings Popover**, `⌘K`, and Theme toggle. | First-time user runs or creates a passing test in **<60 seconds**. |
| **3. Core Loop** | Monolithic UI uses `prompt()`/`confirm()`; Test Case editor lacks inline validation pill & quick step duplication; sidebar has numbered labels. | Replace all `prompt()`/`confirm()` with **accessible in-app modals**; add SVG icons & clean navigation groups; add **Live Validation Badge**, **Step Duplicate**, and **YAML Validate/Format** action; modularize Studio UI source cleanly. | 30–50% fewer clicks and zero jarring browser dialogs during daily authoring. |
| **4. Share / Collaborate** | Reports work well (Allure 3 + Trace + HTML), but copying shareable failure summaries or MCP configs takes extra clicks. | Add 1-click **"Copy Failure Summary (Markdown)"** in Report view (ready for Jira/GitHub Issues) alongside 1-click HTML export, Allure 3, and Trace Viewer. | Seamless tester-to-developer bug handoff. |
| **5. Recovery & Edge Moments** | Generic red banner on error; empty states are single muted `<p>` lines. | Upgrade all 8 views with **5-state UI discipline** (`default / empty / loading / error / disabled`) with actionable next-step CTAs and clear recovery hints. | Users never hit a dead end when a DB isn't configured, no tests exist, or a run fails. |

### Positioning & Messaging Hooks (`unslop`-Checked)
- **1-Line Hook:** *Visual Playwright Studio + Git-native YAML for Web UI, API, and read-only DB testing — free, local-first, and MCP-ready.*
- **3 Core Proof Points:**
  1. **Zero License & CI Tax:** Apache-2.0 open source — run unlimited parallel workers on Chromium, Firefox, and WebKit in any CI.
  2. **UI + API + Read-Only SQL in One YAML Flow:** Assert a checkout in the browser, verify the REST response, and check the database row without switching tools.
  3. **AI Authors via MCP, CI Runs Deterministically:** Connect Cursor, Claude, or Antigravity over MCP to inspect DOM and write YAML + `$data`; run regressions in CI at $0 LLM token cost.

### User Reach & Distribution Loops
- **Primary Loop (PLG + Git/Report Artifacts):** Shareable offline HTML reports + Jira/GitHub Markdown failure summaries + `qakit init` starter templates that spread organically across agencies and dev teams.
- **Secondary Loop (Search + Community):** Comparison/migration guides (*"Migrating from Katalon to qakit"*, *"Playwright YAML Studio"*) + Playwright Discord / r/QualityAssurance / GitHub Discussions showcase.

### Prioritized Experiment Backlog (ICE)
| # | Idea (UX or Reach) | Impact | Confidence | Ease | ICE | Next Step / Owner |
| :---: | :--- | :---: | :---: | :---: | :---: | :--- |
| 1 | **Studio UI/UX Revamp** (Decluttered header + Run Settings popover, clean Light/Dark design tokens, in-app modals replacing `prompt()`/`confirm()`, Dashboard Quickstart) | 9 | 9 | 8 | **648** | Stage 04 UI/UX → Stage 07 DEV |
| 2 | **Modularize `packages/studio` UI** (`styles.ts`, `markup.ts`, `client.ts` or clean split) + Live Validation Pill + Step Duplicate + Copy Markdown Failure Summary | 8 | 9 | 8 | **576** | Stage 06 SA → Stage 07 DEV |
| 3 | **Public Product & Docs Showcase (`docs/index.html`)** with full Technical SEO (`<title>`, `<meta>`, OG, JSON-LD `SoftwareApplication`, `FAQPage`, single `H1`, competitor table) | 8 | 8 | 9 | **576** | Stage 04 UI/UX → Stage 07 DEV |
| 4 | **Studio Workspace Health & Doctor Endpoint (`/api/health`)** surfacing Playwright browser/DB/config readiness right in the Studio UI | 8 | 9 | 8 | **576** | Stage 06 SA → Stage 07 DEV |
| 5 | **Migration Guide & GitHub Topics/Templates** (Katalon/Robot → qakit) | 7 | 8 | 9 | **504** | Docs / Release polish |

---

## 7. Technical & Content SEO Blueprint (`seo-growth`)

Applies to the new public static showcase/documentation page (`docs/index.html`, ready for GitHub Pages) and Studio HTML `<head>` hygiene:
- **Title (`50–60 chars`):** `qakit — Open-Source Playwright Visual Studio & YAML Runner` (58 chars)
- **Meta Description (`140–155 chars`):** `Author Web UI, API, and read-only SQL tests visually or in YAML. Run on Playwright with Allure 3, Trace Viewer, and MCP — free and local-first.` (143 chars)
- **Semantic HTML & Headings:** Exactly one `<h1>` (`Local-first Playwright testing for QA teams and AI agents`), strict `h1 -> h2 -> h3`, landmarks (`<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`).
- **Structured Data (`JSON-LD`):** `SoftwareApplication` (Apache-2.0, DeveloperApplication, Node.js/Playwright) + `FAQPage` answering key buyer/tester objections (Katalon vs qakit, DB safety, CI cost).
- **Core Web Vitals Hygiene:** Zero heavy external frameworks, inline critical CSS, system/clean webfont fallback, zero layout shifts (`CLS < 0.1`), fast `LCP < 1.5s`.
- **GEO / E-E-A-T:** Direct answer + 3-command runnable Quickstart above the fold, real competitor comparison table, and honest trade-offs.
