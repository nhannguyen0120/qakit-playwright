# Stage 02 — PM Roadmap (6-Pillar Hardening & Multi-DB)

## Release Slices
1. **Slice 1 (`@qakit/core`):** Unified `StepReportPayload` + `ActionContext.attachScreenshot()` / `attachArtifact()`, step `timeoutMs`/`retry`/`continueOnError`, suite `teardown`, Web/API actions (`switchTab`, `waitForResponse`, `multipart`, `assertBodyContains`, `assertJsonPath` matchers), HTML/Allure/SARIF reporting.
2. **Slice 2 (Database Expansion):** `db.assertCount`, `db.assertNoRows`, `db.assertRow` operators, driver-level timeout + row caps, dialect metadata, and 3 new packages: `@qakit/db-mssql`, `@qakit/db-oracle` (Thin mode), `@qakit/db-mongodb`.
3. **Slice 3 (Plugins & MCP Parity):** `@qakit/mcp` parity (`appCfg.context`, `defaultWith`, `iframe`/Shadow DOM snapshot, Mobile snapshot/cleanup), `@qakit/mobile` gestures/waits/WebView/artifact screenshots, `@qakit/perf` real CWV (LCP/CLS/INP) + k6 stages/custom script + Lighthouse thresholds, `@qakit/security` Auth/IDOR/Exposure + SARIF findings.
4. **Slice 4 (`@qakit/studio`):** Visual Perf/Security/Mobile report cards, SARIF export, dialect-aware DB Workbench + schema column inspector + `params` UI, Suite tags/shards, Config reload & DB dialect display.

## Risk Register
- **Driver native deps (`oracledb`):** Mitigated by using `oracledb` Pure JS **Thin mode** (zero Instant Client binary).
- **MongoDB non-SQL queries:** Mitigated by strict operation allowlist (`find`, `countDocuments`, `aggregate` with `$out`/`$merge` rejected) + `maxTimeMS` + `.limit()`.
- **Playwright `LCP`/`CLS`/`INP` in headless:** Mitigated by injecting `PerformanceObserver` buffered observers cleanly with fallback values when no user input occurs (`INP`).
