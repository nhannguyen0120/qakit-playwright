# QAKit Post-Overhaul Regression & Remaining UX/Feature Gaps

## 1. Fresh Regression Test Results
- **`pnpm.cmd test`:** PASS across all 14 workspace projects (`core`: 42 tests / 10 files, `studio`: 3 files, `cli`: 2 tests, `mcp`: 1 test, `mobile`: 1 test, `perf`: 1 test, `security`: 1 test, `db-*`: 6 adapters).
- **`pnpm.cmd --filter @qakit-pw/example-multi-app-demo demo`:** PASS (`2 passed, 0 failed`, `4051ms`).

---

## 2. Remaining User-Perspective Gaps (vs. Postman/Bruno, Playwright UI Mode, Katalon, DBeaver, Allure, Appium Inspector, k6, OWASP ZAP)

### P0 — Broken Templates, Silent No-Ops & Blocking Power-User Gaps
1. **CLI `qakit init --with perf` & `--with security` scaffold non-runnable YAML** (`packages/cli/src/index.ts:589-604`):
   - `--with security` emits `security.headersCheck` (does not exist; real ID is `security.auditHeaders`).
   - `--with perf` emits `perf.webVitals` with `url: "/"` and no `ui.goto` step (`perf.webVitals` requires an active Playwright page and has no `url` input).
2. **`@qakit-pw/perf` `defaultRunK6` & `defaultRunLighthouse` silently ignore schema options** (`packages/perf/src/index.ts:62-181`):
   - `defaultRunK6` ignores `stages` and never parses `p(99)` or `http_reqs.rate` (`maxP99Ms` / `minRps` silently no-op).
   - `defaultRunLighthouse` ignores `formFactor`, `minAccessibilityScore`, `minSeoScore`, and `maxTbtMs` (`--only-categories=performance` hardcoded).
3. **Mobile Appium Inspector & MCP `session_snapshot` blind spot** (`packages/mobile/src/index.ts`, `packages/mcp/src/session-store.ts:252-260`):
   - `AppiumSessionClient` lacks `getPageSource()` / `findElements()`, MCP `session_snapshot` returns empty `interactiveElements: []` on mobile, and Studio has no live device screen/XML hierarchy inspector.
4. **Multi-Case YAML asset-level hooks & nested case fields invisible in Studio** (`packages/studio/src/ui/client.ts:634-640, 1237-1265`):
   - Asset-level `beforeSteps`/`afterSteps` and per-case `app`/`data`/`tags`/`description` are not editable in Visual Builder.
5. **Ad-hoc `Send ▶` lacks `$data.*`/`$vars.*`, step-level run, & active env `baseUrl`** (`server.ts:340-354, 1292-1305`, `client.ts:122-133, 410-445`):
   - `/api/api-send` passes empty `{ data: {}, vars: {} }`; `GET /api/meta` omits per-env `baseUrl` overrides so `#env-base-pill` always shows the default `baseUrl`.
   - No step-only / "Run up to step" / "Run from step", no step `disabled` toggle, no cross-phase drag-and-drop, and `state.liveRunning` does not guard Suite/Tree/Dashboard run buttons.

### P1 — High-Impact Parity Gaps
6. **Security parity vs. OWASP ZAP** (`packages/security/src/index.ts`):
   - `auditHeaders`/`auditCookies`/`auditCors`/`auditAuth`/`scanExposure` hard-throw on any finding (even `info`) with no `failOnSeverity` or `ignoreRuleIds` baseline, never populate `remediation`/`description`, and have no passive Playwright response auditing.
7. **Postman/Bruno & DBeaver parity** (`client.ts:797, 2547-2625`, `server.ts:794-854`):
   - API KV rows cannot be unchecked/toggled off; no API scratchpad/collections, GraphQL/WS, response cookies tab, or click-to-extract variable into `$env`/`$data`.
   - DB Explorer lacks `EXPLAIN` plan, persisted Saved Queries, cell copy, row JSON drawer, and client-side sort/filter; `btn-db-preview-top` runs current `state.dbSql` instead of resetting to top-50 preview.
8. **CLI & MCP parity** (`packages/cli/src/index.ts`, `packages/mcp/src/server.ts`, `test-runner.ts:168`):
   - CLI lacks `qakit record`, `--report sarif`, `--retries`, `--grep`, `--repeat-each`, and `--tag` support for YAML/folder runs; `validate` & MCP `validate_asset` skip `suite.teardown`.
   - `test-runner.ts:168` / `McpSessionStore.exec()` launch Chromium even for app-scoped API/DB/mobile actions.
9. **Studio state bugs & Suite `teardown`** (`client.ts:642-665, 1555-1565, 2183-2273, 2472-2483`):
   - `openTestCase()` does not clear `state.liveStepStates`; clearing `#tc-data` leaves stale `state.tcDataKeys`; `data-top-key` does not set `state.dataDirty = true`; Suite Builder omits `suite.teardown` and overwrites custom `tests[]` order on save.
10. **Perf charts & step skipping** (`schemas.ts:3-64`, `allure.ts:216`, `client.ts:3193-3202`):
    - No `skip`/`disabled` flag or `Status.SKIPPED` in Allure; no latency percentile/trend charts for Perf; no step-level live "Pick Locator from Browser".

### P2 — Ergonomics & Polish
11. **Scroll reset** in `renderSuiteTab`, `renderDataTab`, `renderDatabaseTab`; **Command Palette (`Ctrl+K`)** missing `tokyo`/`dracula` themes and `.suite.json`/`.data.ts` jump; **Explorer** missing Duplicate YAML/Suite button; **Reports** missing JSON/JUnit export buttons, per-report delete, and `.qakit/artifacts` retention cleanup; **Mobile** missing `tapAt`, `pressKeyCode`, `acceptAlert`/`dismissAlert`.
