# Stage 09 — Security Audit Report (`security-audit`)

> **Product:** `qakit` v0.2.0 Revamp
> **Mode:** Unit Review (Full Release Security Audit)
> **Independent Verifier:** `research` subagent (`Independent Security Verifier`, conversation `4335fdba-82e6-4763-9507-17545237e1c2`)
> **Release Gate Verdict:** **`PASS`** (0 Confirmed Critical, 0 Confirmed High, 0 Confirmed Medium, 3 Confirmed Low, 0 Needs Validation)

---

## 1. Trust Boundaries & Coverage Ledger

| Unit / Module | Files Audited | Trust Boundary / Sinks | Status |
| :--- | :--- | :--- | :---: |
| **1. Studio HTTP Server, Auth/Origin, CSP, Path & Exec Sinks** | `packages/studio/src/server.ts`, `recorder.ts`, `packages/core/src/workspace/asset-manager.ts`, `runner/reporter.ts` | Localhost HTTP (`127.0.0.1`), Browser Origin/CSRF/DNS-Rebinding → Workspace FS & Child Processes | **audited** |
| **2. Studio Frontend XSS & DOM Sinks** | `packages/studio/src/ui.ts`, `ui/markup.ts`, `ui/client.ts`, `docs/index.html` | Server JSON / YAML / DB / Report Data → Browser DOM (`innerHTML`) | **audited** |
| **3. Core Security Guards** | `packages/core/src/security/sql-guard.ts`, `path-guard.ts`, `secret-redactor.ts`, `adapters/db-adapter.ts`, `db-postgres/src/index.ts`, `db-mysql/src/index.ts` | Untrusted SQL / Relative Paths / Secret Payloads → DB Drivers, FS, Logs/API | **audited** |
| **4. MCP Server & Localhost HTTP Transport** | `packages/mcp/src/http-server.ts`, `server.ts`, `session-store.ts` | Localhost Streamable HTTP / Stdio AI Agent Inputs → Workspace CRUD, Playwright, Read-Only DB | **audited** |
| **5. CI/CD & Supply Chain** | `.github/workflows/ci.yml`, `pnpm-lock.yaml` (`pnpm audit`) | GitHub Actions Runner & Dependencies → Repo Build/Test | **audited** |

---

## 2. Confirmed Findings (0 Critical / 0 High / 0 Medium / 3 Low)

| ID | Severity | CWE / Class | Location (`file:line`) | Source-to-Sink Proof | Remediation (Hardening Backlog) |
| :--- | :---: | :--- | :--- | :--- | :--- |
| **LOW-01** | Low | CWE-89 (Defense-in-Depth Lexer Edge Case) | `packages/core/src/security/sql-guard.ts:64-84` | `stripCommentsAndStrings` recognizes `''` escapes but not backslash escapes (`\'`) in MySQL/PG `E'...'`. Actual write execution is still blocked at the DB layer (`{ readOnly: true }`, `BEGIN TRANSACTION READ ONLY`, `SET SESSION TRANSACTION READ ONLY`, `multipleStatements: false`). | Handle `\\` escapes inside single-quoted strings in `stripCommentsAndStrings()`. |
| **LOW-02** | Low | CWE-693 (CSP Hardening) | `packages/studio/src/server.ts:162-163` | `GET /` CSP includes `'unsafe-inline'` for script/style to support the zero-build single-file Studio shell (`connect-src 'self'`, `object-src 'none'`, `frame-ancestors 'self'` enforced; 0 DOM XSS sinks found). | Future hardening: use per-request CSP nonces (`'nonce-<random>'`). |
| **LOW-03** | Low | CWE-829 (Supply-Chain Pinning) | `.github/workflows/ci.yml:16,19,22` | Third-party GitHub Actions (`actions/checkout@v4`, `pnpm/action-setup@v4`, `actions/setup-node@v4`) use mutable `@v4` tags instead of commit SHAs. | Pin third-party actions to immutable 40-char commit SHAs. |

---

## 3. Needs Validation (No Severity Assigned)
- None (`0` items).

---

## 4. Rejected Candidates (False Positives Filtered by Independent Verifier)
1. **Command Injection via `execFile` / `spawn` (`server.ts:962,997`, `recorder.ts:43,151`) — `rejected`:** All child processes use `shell: false` with argv arrays, strict browser allowlist, `http:`/`https:` URL check, and `resolveSafePath` + `.zip` regex.
2. **Path Traversal on Static Assets, Artifacts, Trace Files & MCP Tools (`server.ts`, `path-guard.ts`, `asset-manager.ts`, `mcp/src/server.ts`) — `rejected`:** `resolveSafePath` + `resolveProtectedSafePath` block `..`, cross-drive paths, `.git`, `node_modules`, `.qakit`, `dist`, and root config/`.env` mutations.
3. **DNS Rebinding & Cross-Origin CSRF (`server.ts:115-136`, `mcp/src/http-server.ts:14-36`) — `rejected`:** Both servers bind strictly to `127.0.0.1` and validate `Host`, `Origin`, `Sec-Fetch-Site`, and JSON `Content-Type`.
4. **DOM XSS in Studio Frontend & Showcase (`ui/markup.ts`, `ui/client.ts`, `docs/index.html`, `reporter.ts`) — `rejected`:** Zero `eval`/`new Function`/`document.write`; all 17 `innerHTML` assignments escape dynamic values via `escapeHtml()` or `encodeURIComponent()`.
5. **Secret Exposure in Logs, SSE, `/api/health`, and MCP Responses (`secret-redactor.ts`, `server.ts`, `mcp/src/server.ts`) — `rejected`:** All responses pass through `redactSecrets()`; `/api/health` exposes only counts, `process.version`, and boolean `playwrightChromiumInstalled`.

---

## 5. Dependency & CI Hygiene
- **`pnpm audit --audit-level=moderate`:** `No known vulnerabilities found` (0 Critical, 0 High, 0 Moderate).
- **Zero New Dependencies Added:** `package.json` dependency footprint unchanged.
- **CI Permissions:** Least-privilege `permissions: contents: read`; safe triggers (`push`, `pull_request` only); deterministic `pnpm install --frozen-lockfile`.

---

## 6. Final Release Gate Verdict
- **Verdict:** **`PASS`** — **0 confirmed Critical/High** vulnerabilities. All 5 security units audited and independently verified. Cleared for release.
