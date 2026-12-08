# qakit

> **Open-source, AI-native Keyword-Driven Testing platform built on Playwright** — unify **Web UI, HTTP API, and Read-Only DB** testing across multiple applications with a **Local Visual Studio**, **Official Allure 3 + Embedded Playwright Trace Viewer**, **Offline & Live Domain-Aware MCP Server**, and declarative **Multi-Case YAML + `$data`**.

[Tiếng Việt (Vietnamese Guide)](./docs/README.vi.md) · [Contributing](./CONTRIBUTING.md) · [Security](./SECURITY.md) · [Changelog](./CHANGELOG.md) · License: **Apache-2.0**

---

## Architecture (Strict 3-Layer Separation)

```mermaid
flowchart LR
  subgraph Assets["3. Test Assets (User Repo)"]
    YAML["Multi-Case YAML<br/>(tests/<domain>/*.yaml)"]
    DATA["$data Modules<br/>(data/*.data.ts)"]
    SUITE["Regression Suites<br/>(suites/*.suite.json)"]
  end

  subgraph Interfaces["2. Visual & AI Interfaces"]
    STUDIO["@qakit/studio<br/>8-Tab Local Web App<br/>(Folder Tree, Codegen, Allure 3, Trace Viewer)"]
    MCP["@qakit/mcp<br/>21-Tool Offline & Live MCP<br/>(Stdio + Localhost HTTP)"]
    CLI["@qakit/cli<br/>init, doctor, schema, run, validate, studio, mcp"]
  end

  subgraph Core["1. @qakit/core (Headless Engine)"]
    REG["Layered Action Registry<br/>(Global + App-Scoped + Zod)"]
    PW["Playwright-Native Runners<br/>(UI LocatorBuilder + APIRequestContext)"]
    DB["Read-Only DB Adapters<br/>(SQLite / Postgres / MySQL)"]
    REP["Reporters<br/>(Allure 3 SDK, Offline HTML, JUnit, JSON)"]
  end

  Assets <--> Interfaces
  Interfaces --> Core
```

---

## Why Testers & QA Teams Choose `qakit`

- **100% Playwright-Native Core (`@qakit/core`):** Full `LocatorBuilder` (`role`, `testId`, `label`, `placeholder`, `text`, `altText`, `title`, `css`, `xpath`, `frame`, `filter`, `chain`), Playwright web-first `expect()`, `APIRequestContext`, dialogs, popups, downloads, route mocking, cookies, `storageState` reuse (`suite.setup`), cross-browser (`chromium`, `firefox`, `webkit`), and parallel worker-scoped browser reuse.
- **Declarative Multi-Case YAML + Data-Driven `forEach`:** Store multiple test cases in one `.yaml` asset with shared `beforeSteps`, `afterSteps`, `forEach: "$data.<array>"` (`$row.*`, `$rowIndex`), `$data.*`, `$vars.*`, and auto-loaded `.env` (`$env.*`).
- **8-Tab Local Visual Studio (`@qakit/studio`):**
  1. **Dashboard** — Suite pass/fail KPIs & execution history.
  2. **Test Case** — Collapsible **Folder Tree** (create/rename/move with automatic `.suite.json` & `data:` path refactoring, **Run Folder**, **Add Folder to Suite**), Visual Builder ↔ Raw YAML, Drag-and-Drop steps, `{$}` token picker, `⌖` Playwright Locator Helper.
  3. **Test Suite** — Folder-grouped test picker, parallel workers, retries, `setup`.
  4. **Test Data** — Visual Group/Field builder + 4 IDE code themes (`Midnight`, `Tokyo Night`, `Dracula`, `Clean Light`) with dynamic `.data.ts` protection.
  5. **Database** — Strictly read-only SQL explorer (SQLite, PostgreSQL, MySQL).
  6. **Config & `.env`** — Visual `.env` secret manager, Action Catalog, `+ New Custom Action` scaffolder, and 1-click **MCP & External Agent Integration** configs.
  7. **Recording** — Genuine **Playwright Codegen** transpiled live into YAML steps with Smart `$data` extraction and browser picker.
  8. **Report** — **Official Allure 3 Awesome Report** embedded inside Studio, **Embedded Playwright Trace Viewer** (for both passed & failed runs), per-step Evidence Drawers (inputs, outputs, optional every-step screenshots), and offline 4-tab HTML export.
- **Full Offline & Live MCP Server (`@qakit/mcp`):** 21 tools + 3 MCP resources (`qakit://guide`, schemas) + `requirement_to_regression` prompt over **Stdio** or **Localhost Streamable HTTP** (`--http --port 4330`) so external AI agents from any repo can analyze requirements, inspect live DOM (`session_snapshot`), record verified steps, save multi-case YAML + `$data`, update regression suites, and run tests deterministically at **0 LLM token cost** in CI.
- **Read-Only DB Safety & Secret Redaction:** Dual-layer read-only SQL guard + DB read-only transactions (`@qakit/db-postgres`, `@qakit/db-mysql`, built-in SQLite) and automatic secret scrubbing across logs, reports, and MCP responses.

---

## Quickstart (60 Seconds)

> **Prerequisites:** Node.js `>= 22.5.0` and `pnpm`

```bash
# 1. Install dependencies & Playwright Chromium
pnpm install
npx playwright install chromium

# 2. Verify environment, lint, build, tests, and multi-app E2E demo
pnpm lint
pnpm build
pnpm test
pnpm --filter @qakit/example-multi-app-demo demo
```

### Scaffold a New Project & Check Health

```bash
# Scaffold tests/, suites/, data/, .env.example, and VS Code JSON Schemas
node packages/cli/dist/index.js init --dir ./my-qa-project

# Check Node.js, Playwright browser binary, config, and DB connectivity
node packages/cli/dist/index.js doctor --config ./my-qa-project/qakit.config.ts

# Launch Local Visual Studio
node packages/cli/dist/index.js studio --config examples/multi-app-demo/qakit.config.ts --port 4320
```

---

## CLI Reference

```bash
# Environment health check
qakit doctor --config qakit.config.ts

# Export JSON Schemas for VS Code / Cursor YAML & Suite autocomplete
qakit schema --dir .qakit/schemas

# Scaffold a new App-scoped custom action (TypeScript + Zod)
qakit add-action storefront checkout

# Validate YAML test assets or JSON suites offline (beforeSteps, steps, afterSteps, setup, $data)
qakit validate suites/smoke.suite.json --config qakit.config.ts

# Run tests/suites in parallel with cross-browser, HTML report, and official Allure 3 results
qakit run suites/smoke.suite.json \
  --config qakit.config.ts \
  --browser chromium \
  --workers 2 \
  --screenshot-on-failure \
  --trace retain-on-failure \
  --report html --report-file reports/smoke.html \
  --allure-results .qakit/allure-results

# Start Domain-Aware MCP server (Stdio or Offline Localhost HTTP)
qakit mcp --config qakit.config.ts
qakit mcp --http --port 4330 --config qakit.config.ts
```

---

## License

Licensed under the **Apache License, Version 2.0**. See [LICENSE](./LICENSE).
