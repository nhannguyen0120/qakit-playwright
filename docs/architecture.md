# Architecture — Strict 3-Layer Separation

`qakit` is engineered around three isolated layers so test assets remain portable in Git, the execution engine stays headless and fast in CI, and visual/AI interfaces stay thin and swappable.

```mermaid
flowchart LR
  subgraph L3["Layer 3: Test Assets (Your Git Repo)"]
    YAML["Multi-Case YAML<br/>tests/<domain>/*.yaml"]
    DATA["$data Modules<br/>data/*.data.ts"]
    SUITE["Regression Suites<br/>suites/*.suite.json"]
    ACT["App-Scoped Actions<br/>actions/*.actions.ts"]
  end

  subgraph L2["Layer 2: Visual, CLI & AI Interfaces"]
    STUDIO["@qakit-pw/studio<br/>Localhost 8-Tab Web App"]
    MCP["@qakit-pw/mcp<br/>26 Tools (Stdio + Localhost HTTP)"]
    CLI["@qakit-pw/cli<br/>init, doctor, validate, run, studio, mcp"]
  end

  subgraph L1["Layer 1: @qakit-pw/core (Headless Engine)"]
    REG["Layered Action Registry<br/>(Plugins + Domain Packs + Zod)"]
    PW["Cross-Engine Locator & Runners<br/>(Playwright + Appium + API)"]
    DB["Read-Only DB Adapters<br/>(SQLite / Postgres / MySQL)"]
    SEC["Security Guards<br/>(SQL Guard + Path Guard + Redactor)"]
    REP["Correlated Logger & Reporters<br/>(runId + Allure 3 + HTML + JUnit)"]
  end

  L3 <--> L2
  L2 --> L1
```

## Layer 1 — `@qakit-pw/core` (Headless Engine)
- **Zero UI dependency:** Never imports Studio or frontend code.
- **Playwright-Native Abstraction:** All browser interactions, web-first assertions, network interception, storage/cookies, tracing, and HTTP API calls use `playwright` (`Page`, `Locator`, `BrowserContext`, `APIRequestContext`).
- **Single-Source-of-Truth Schemas & Domain Packs:** Every Global, Plugin (`QakitPlugin`), and App-scoped Action declares a Zod schema plus `capability`, `riskLevel`, and `presets`. `defineDomainPack()` scopes capabilities per app, injects `defaultWith` beneath step inputs before Zod validation, and exposes 1-click presets to Studio.
- **Unified Cross-Engine Locator Builder:** `LocatorBuilder` + `resolveAppiumLocator()` unify Playwright Web strategies (`role`, `label`, `placeholder`, `text`, `testId`, `css`, `xpath`, `frame`) and Appium 2 Mobile strategies (`accessibilityId`, `id`, `className`, `androidUiAutomator`, `iosPredicate`, safe XPath 1.0 `concat(...)`).
- **Correlated System-Wide Logging:** `QakitLogger` and `RunEvent` carry `runId`, `layer` (`core` | `plugin` | `studio` | `mcp` | `cli`), `capability`, `actionId`, and `stepIndex` with secret redaction across CLI, Studio SSE/Reports, and MCP `stderr`.
- **Security Boundaries:**
  - `assertReadOnlySql()` + DB-level read-only transactions (`SQLite`, `@qakit-pw/db-postgres`, `@qakit-pw/db-mysql`).
  - `resolveSafePath()` + `resolveProtectedSafePath()` preventing workspace escape and protected-file overwrites.
  - `redactSecrets()` scrubbing credentials and `$env.*` values across logs, reports, SSE, and MCP outputs.

## Layer 2 — `@qakit-pw/studio`, `@qakit-pw/mcp`, `@qakit-pw/cli`
- **`@qakit-pw/studio`:** Zero-build TypeScript HTTP server bound strictly to `127.0.0.1` with `Host`/`Origin`/`Sec-Fetch-Site` validation and `Content-Security-Policy` on `GET /`. Delegates all execution and file operations to `@qakit-pw/core`.
- **`@qakit-pw/mcp`:** Exposes 26 domain-scoped tools, 3 resources (`qakit://guide`, schemas), and the `requirement_to_regression` prompt over Stdio or Localhost Streamable HTTP so external AI coding agents author deterministic YAML locally.
- **`@qakit-pw/cli`:** Thin Commander wrapper invoking `@qakit-pw/core`, `@qakit-pw/studio`, and `@qakit-pw/mcp`.

## Layer 3 — Test Assets (Declarative & Git-Native)
- YAML files select registered actions and pass inputs / `$data.*` / `$vars.*` / `$env.*`.
- Complex domain logic lives in typed TypeScript App Actions (`actions/*.actions.ts`) and dynamic `.data.ts` modules — never bloated scripting inside YAML.
