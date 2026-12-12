# Stage 06 — SA Architecture & Security Threat Model

## Architecture Decisions
1. **ADR-01 (Additive `StepReportPayload`):** Add `report?: StepReportPayload` on `StepResult` and `attachScreenshot`/`attachArtifact` on `ActionContext` (`packages/core/src/actions/types.ts`). Zero breaking changes to existing `output` contracts.
2. **ADR-02 (Fail-Closed Multi-DB Safety):**
   - SQL adapters (`SQLite`, `Postgres`, `MySQL/MariaDB`, `MSSQL`, `Oracle`) enforce `assertReadOnlySql()` + driver-level read-only transactions/options + `timeoutMs` (default 10s) + `maxRows` (default 1000).
   - `MongoDB` (`@qakit/db-mongodb`) restricts operations to `find`, `countDocuments`, and `aggregate` (rejecting `$out` and `$merge` stages at any nesting depth) + `maxTimeMS` + `.limit(maxRows)`.
3. **ADR-03 (Mobile Artifact & Context Safety):**
   - `mobile.screenshot` delegates file creation to `ctx.attachScreenshot()` (`resolveSafePath` inside `.qakit/artifacts/<runId>/`), never accepting arbitrary user paths for writes outside workspace artifacts.
4. **ADR-04 (Custom k6 Script & Security URL Safety):**
   - `perf.k6Load` `scriptPath` MUST pass `resolveSafePath(workspaceRoot, scriptPath)` before passing to `k6`.
   - All security/perf HTTP probes enforce `assertAllowedTargetUrl` + `maxRedirects: 0`.
5. **ADR-05 (SARIF 2.1.0 & Studio XSS Safety):**
   - `formatSarifReport` runs through `redactSecrets()` before serialization; all Studio card/table fields pass through `escapeHtml()`.
