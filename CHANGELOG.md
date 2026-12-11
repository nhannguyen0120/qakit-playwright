# Changelog

All notable changes to **qakit** will be documented in this file.

## [Unreleased] - Unified Abstraction, Cross-Engine Locator Builder & Correlated Logging

### Added
- **Unified Capability, Plugin & Domain Pack Abstraction (`@qakit/core`, `@qakit/perf`, `@qakit/security`, `@qakit/mobile`):**
  - Added `CapabilityId`, `ActionRiskLevel`, `QakitPlugin`, `DomainPack`, `defineDomainPack()`, per-app `capabilities` allowlists, `defaultWith` pre-Zod merging, and `presets` metadata.
  - Added `perfPlugin()`, `securityPlugin()`, `mobilePlugin()`, and updated `examples/multi-app-demo/qakit.config.ts` to showcase `QakitPlugin` + `defineDomainPack()`.
- **Unified Cross-Engine Locator Builder:**
  - Extended `LocatorBuilder` with mobile strategies (`accessibilityId`, `id`, `className`, `androidUiAutomator`, `iosPredicate`) and `resolveAppiumLocator()` with XPath 1.0 `concat(...)` literal escaping.
  - Integrated unified `selector: LocatorInput` into `@qakit/mobile` actions alongside legacy `{ using, value }`.
- **Correlated Logging & Studio UI Upgrades:**
  - Propagated `runId`, `layer`, and `capability` across `QakitLogger`, `RunEvent` (`suite:start`, `test:start`, `step:start`, `step:end`), `SuiteRunResult`, `TestRunResult`, `@qakit/mcp` (`stderr` logging), and `@qakit/studio` Live SSE / Reports.
  - Added Studio capability filter pills (`#tc-cap-pills`), 1-click Step Card presets, Unified Locator Builder modal (`#loc-engine` Web/Mobile), and Config tab Domain Packs & External Engine Health (`k6`, `nuclei`, `appium`).

## [0.2.0] - Studio UI/UX Revamp, Security Hardening & OSS Launch Readiness

### Added
- **`@qakit/studio`:**
  - Modularized Studio UI (`ui/styles.ts`, `ui/markup.ts`, `ui/client.ts`) with **Playwright Emerald** design system (**Graphite Dark** + **Editorial Light** + Tokyo Night + Dracula, WCAG AA contrast, `tabular-nums`, inline SVG iconography).
  - Decluttered top command bar with **Run Options Popover** (`#btn-run-opts`) and live Workspace Health pill (`GET /api/health`).
  - Dashboard **Workspace Health Strip**, **Quickstart Strip**, and **Recent Execution Trend** clickable bar chart (`GET /api/dashboard` `recentRuns` up to 12 runs).
  - Accessible In-App Dialog Modal (`#dialog-backdrop`) replacing all 14 native `window.prompt()` / `window.confirm()` calls.
  - Test Case **Live Validation Pill** (`#tc-valid-badge`), `Ctrl/Cmd+S` save shortcut, and Report **1-Click Copy Markdown Summary** (`#btn-copy-md-summary`).
  - Strict `Content-Security-Policy` and `Referrer-Policy: no-referrer` headers scoped to `GET /`.
- **Security & Accessibility Hardening:**
  - Fail-closed backslash-escaped quote (`\'`) rejection in `@qakit/core` `assertReadOnlySql` preventing cross-dialect parser differentials across SQLite, PostgreSQL, and MySQL.
  - Keyboard-accessible sidebar navigation (`tabindex="0"`, `role="button"`, `Enter`/`Space`) and explicit `aria-label` attributes on step icon buttons.
- **OSS Docs, Showcase & Packaging:**
  - Static Technical SEO showcase page (`docs/index.html`, `docs/robots.txt`, `docs/sitemap.xml`) with `SoftwareApplication` & `FAQPage` JSON-LD and real Studio screenshots (`docs/assets/*.png`).
  - Complete docs suite (`docs/verified-capabilities.md`, `docs/quickstart.md`, `docs/architecture.md`, `docs/mcp-setup.md`, `docs/ci-github-actions.md`, `docs/troubleshooting.md`, `docs/migration-guide.md`, `docs/faq.md`, `docs/use-cases/`, `docs/case-studies/`, `BETA_TESTING.md`, `ROADMAP.md`) and GitHub Issue/PR/Discussion templates.
  - Publish-ready npm metadata (`publishConfig.access = "public"`, `repository`, `homepage`, `bugs`, `keywords`, `engines`, per-package `README.md`) across all 6 `@qakit/*` packages.

## [0.1.0] - Initial Open Source Release

### Added
- **`@qakit/core`:**
  - Layered `ActionRegistry` (`global` + `app`-scoped actions with Zod schemas).
  - Full Playwright-native `PlaywrightUiAdapter` (`LocatorBuilder`, web-first `expect()`, dialogs, popups, downloads, route mocking, cookies, `storageState`, tracing, screenshots) and `PlaywrightApiAdapter` (`APIRequestContext`).
  - Multi-case YAML test assets (`cases: [...]`), `beforeSteps`, `afterSteps`, declarative data-driven `forEach` (`$row.*`, `$rowIndex`), JSON suites with `setup`, parallel worker-scoped browser reuse, tag filtering, and CI sharding.
  - Shared Workspace Folder Tree & safe auto-refactoring asset manager (`listWorkspaceAssets`, `createWorkspaceFolder`, `moveOrRenameWorkspaceAsset`, `deleteWorkspaceAsset`, `addTestsToSuiteFile`, `runTestFolder`).
  - Official `allure-js-commons` SDK writer (`writeAllureResults`), 4-tab offline HTML reporter (`formatHtmlReport`), JUnit XML, JSON, and Console reporters.
  - Built-in Read-Only SQLite adapter + optional `@qakit/db-postgres` and `@qakit/db-mysql` read-only plugins.
- **`@qakit/studio`:**
  - 8-tab Local Visual Studio (Dashboard, Test Case, Test Suite, Test Data, Read-Only Database, Config & `.env`, Playwright Codegen Recorder, Report).
  - Collapsible Folder Tree with Rename/Move auto-refactoring, Run Folder, Add Folder to Suite, and Pass/Fail status dots.
  - Embedded **Official Allure 3 Awesome Report** (`/allure-report/*`) and **Embedded Playwright Trace Viewer** (`/trace-viewer/*`).
  - Cross-browser engine selector (`chromium`, `firefox`, `webkit`), Run Mode (`Headless` / `Headed` / `Debug Slow`), Trace toggle, and Every-Step Screenshot toggle.
- **`@qakit/mcp`:**
  - 21-tool Offline & Live Domain-Aware MCP server (`session_snapshot`, `session_exec`, `session_undo/reset`, `session_save_yaml` with `append_case`/`extractDataFile`/`addToSuite`, Folder/YAML/`$data`/Suite CRUD, Read-Only DB, `run_test`, `run_folder`), 3 MCP Resources, and `requirement_to_regression` workflow prompt.
  - Dual offline transports: Stdio and Localhost Streamable HTTP (`--http --port 4330`).
- **`@qakit/cli`:**
  - Commands: `init`, `doctor`, `schema`, `add-action`, `list-actions`, `validate`, `run`, `studio`, `mcp`.
- **License & OSS Readiness:** Apache-2.0 license, English & Vietnamese docs, `CONTRIBUTING.md`, `SECURITY.md`, GitHub Actions CI, and Studio Dogfooding E2E test.
