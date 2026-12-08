# Changelog

All notable changes to **qakit** will be documented in this file.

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
