# Verified Capabilities & Compatibility Matrix (`qakit` v0.2.0)

> Every claim below has been independently executed and verified against the live codebase (`pnpm lint`, `pnpm build`, `pnpm test`, `multi-app-demo` E2E, `pnpm audit`, and `npm pack --dry-run`). Known limitations are listed transparently.

---

## 1. Verified Environment Matrix

| Component | Verified Version | Status |
| :--- | :--- | :---: |
| **OS** | Windows 11 (PowerShell 5.1) + GitHub Actions `ubuntu-latest` CI | Verified |
| **Node.js** | `>= 22.5.0` (built-in `node:sqlite`) | Verified |
| **pnpm** | `12.26.0` | Verified |
| **Playwright** | `1.65.2` (Chromium verified locally; Firefox & WebKit supported via Playwright) | Verified |
| **Allure CLI / SDK** | `allure` `3.33.0`, `allure-js-commons` `3.16.0` | Verified |
| **MCP SDK** | `@modelcontextprotocol/sdk` `1.32.2` | Verified |
| **Security Audit (`pnpm audit --audit-level=moderate`)** | **0 known vulnerabilities** | Verified |

---

## 2. Verified CLI Commands (`@qakit-pw/cli` v0.2.0)

| Command | Verified Purpose | Automated Proof |
| :--- | :--- | :--- |
| `qakit init --dir <dir>` | Scaffolds `qakit.config.ts`, `tests/`, `suites/`, `data/`, `.env.example`, VS Code JSON Schemas | `packages/cli/test/cli.test.ts` |
| `qakit doctor --config <path>` | Checks Node.js version, Playwright browser binary, config validity, and DB connectivity | `packages/cli/src/index.ts` |
| `qakit schema --dir <dir>` | Exports YAML Test Case and JSON Test Suite JSON Schemas | `packages/cli/src/index.ts` |
| `qakit add-action <app> <verb>` | Scaffolds a typed App-scoped custom action (TypeScript + Zod) | `packages/cli/src/index.ts` |
| `qakit list-actions --config <path>` | Lists Global + App-scoped registered actions | `packages/cli/test/cli.test.ts` |
| `qakit validate <target>` | Validates YAML test assets, `$data` references, and JSON suites offline | `packages/cli/test/cli.test.ts` |
| `qakit run <target>` | Runs YAML or JSON suite with `--browser`, `--workers`, `--tag`, `--exclude-tag`, `--shard`, `--trace`, `--report`, `--allure-results` | `packages/core/test/*`, `examples/multi-app-demo` |
| `qakit studio --config <path> --port <n>` | Starts localhost-only 8-tab Visual Studio (`127.0.0.1`) | `packages/studio/test/studio-server.test.ts`, `dogfood-studio.test.ts` |
| `qakit mcp [--http --port 4330]` | Starts 26-tool Domain-Aware MCP server (Stdio or Localhost Streamable HTTP) | `packages/mcp/test/mcp-server.test.ts` |

---

## 3. Verified Core, Studio, MCP & Security Guarantees

| Capability | Verification Evidence |
| :--- | :--- |
| **Playwright-Native UI & API** | Full `LocatorBuilder` (`role`, `label`, `placeholder`, `text`, `altText`, `title`, `testId`, `css`, `xpath`, `frame`, `filter`, `chain`), dialogs, popups, downloads, route mocking, cookies, `storageState`, `APIRequestContext` — `packages/core/test/playwright-abstraction.test.ts`, `locator-and-parallel.test.ts`, `p0-p1-features.test.ts`. |
| **Multi-Case YAML + `forEach` + `$data`/`$vars`/`$env`** | `packages/core/test/spec-and-data.test.ts`, `group1-features.test.ts`. |
| **Dual-Layer Read-Only SQL Guard** | Blocks `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `TRUNCATE`, multi-statements, CTE writes, `INTO OUTFILE`, and backslash-escaped quotes (`\'`) across SQLite (`{ readOnly: true }`), PostgreSQL (`default_transaction_read_only=on`), and MySQL (`multipleStatements: false`, `SET SESSION TRANSACTION READ ONLY`) — `packages/core/test/security.test.ts`, `db-postgres`, `db-mysql`. |
| **Workspace Path Guard & Secret Redaction** | Rejects `../`, cross-drive paths, `.git`/`node_modules`/`.qakit` mutations; scrubs sensitive keys & `$env.*` values across logs, reports, SSE, and MCP responses — `packages/core/test/security.test.ts`. |
| **Local Studio UI (8 Views) & CSP** | Localhost-only (`Host`/`Origin`/`Sec-Fetch-Site`), CSP + `Referrer-Policy` on `GET /`, `GET /api/health`, Dashboard Regression Trend, zero `window.prompt()`/`window.confirm()`, live 12-step Playwright dogfooding E2E — `packages/studio/test/studio-server.test.ts`, `dogfood-studio.test.ts`. |
| **26-Tool MCP Server** | Verified scoped discovery, live browser exploration, YAML recording, deterministic replay, and Localhost HTTP `/health` — `packages/mcp/test/mcp-server.test.ts`. |

---

## 4. Known Limitations (Honest Scope)
- **Web + API + Read-Only SQL Only:** Native iOS/Android mobile binaries are intentionally out of scope (use Maestro or Appium for native mobile).
- **Local-First Execution:** No hosted SaaS cloud grid or multi-tenant user auth is bundled; run parallel workers locally or on your own CI runners (GitHub Actions, GitLab CI, Jenkins).
- **Zero-Build Studio CSP:** `GET /` currently uses `'unsafe-inline'` for its single-file localhost bundle (per-request CSP nonces are tracked for v0.3).
