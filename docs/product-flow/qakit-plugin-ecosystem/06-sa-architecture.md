# Stage 06 — Solution Architecture & Contracts (`qakit-plugin-ecosystem`)

> **Architecture Rule:** Zero new runtime dependencies added to `@qakit/core`. All 3 plugins are optional workspace packages (`packages/perf`, `packages/security`, `packages/mobile`) depending only on `@qakit/core` + `zod` (already in monorepo — **0 new third-party npm packages installed**, 0 new CVE surface!).

---

## 1. Package & Layer Architecture

```mermaid
flowchart TB
  subgraph OptionalPlugins["Optional Plugin Packages (Opt-In)"]
    PERF["@qakit/perf<br/>k6 CLI + Lighthouse CLI + Playwright Web Vitals"]
    SEC["@qakit/security<br/>Nuclei CLI + Playwright Passive OWASP Checks"]
    MOB["@qakit/mobile<br/>Appium 2 W3C WebDriver Client"]
  end

  CORE["@qakit/core (Headless Engine)<br/>defineAction + ActionRegistry + assertAllowedTargetUrl + Playwright"]
  STUDIO["@qakit/studio + @qakit/cli + @qakit/mcp<br/>Auto-discovers all registered plugin actions via Zod schemas"]

  PERF --> CORE
  SEC --> CORE
  MOB --> CORE
  STUDIO --> CORE
```

---

## 2. Explicit Contracts & Security Invariants

### 2.1 `@qakit/core` — `assertAllowedTargetUrl` & `checkCommandAvailable`
- Located at `packages/core/src/security/target-guard.ts`, exported from `packages/core/src/index.ts`.
- Rejects control characters (`[\x00-\x1f\x7f]`) in `target`, requires `http:`/`https:` on both `base` and `resolved`, rejects embedded `username`/`password` on both `base` and `resolved`, and enforces `resolved.origin === base.origin`.
- Also adds optional `maxRedirects?: number` to `ApiRequestOptions` (`PlaywrightApiAdapter.request`) so security checks pass `maxRedirects: 0` (preventing redirect-based SSRF).
- Exports shared `checkCommandAvailable(cmd)` (`execFile(cmd, ["--version"], { shell: false, timeout: 3000 })`) for `@qakit/cli` (`doctor`) and `@qakit/studio` (`GET /api/health`).

### 2.2 `@qakit/perf` (`packages/perf`)
- Exports `createPerfActions(options?: PerfPluginOptions): ActionDefinition[]` + `perfActions`.
- `PerfPluginOptions`: `{ maxVus?: number /* default 50 */, maxDurationSec?: number /* default 60 */, runK6?, runLighthouse? }`.
- `perf.k6Load`: validates target against `ctx.baseUrl`, passes `{ redirects: 0 }` in k6 `http.request()`, serializes config via `JSON.stringify`, writes to `fs.mkdtemp`, invokes `execFile("k6", ..., { shell: false, timeout })`, cleans up in `finally`.
- `perf.lighthouse`: writes JSON report to temp file `--output-path=<tmp>/report.json` (avoids 1MB `stdout` `maxBuffer` crash) with explicit timeout and cleans up in `finally`.

### 2.3 `@qakit/security` (`packages/security`)
- Exports `createSecurityActions(options?: SecurityPluginOptions): ActionDefinition[]` + `securityActions` (`SecurityPluginOptions`: `{ runNuclei? }`).
- Passive actions (`security.auditHeaders`, `security.auditCookies`, `security.auditCors`) use `ctx.api.request` with `maxRedirects: 0` on `assertAllowedTargetUrl(path, ctx.baseUrl)`:
  - `security.auditCookies` splits multi-value `Set-Cookie` on `\n` (never `,`).
  - `security.auditCors` flags reflected `probeOrigin` + `ACAC: true` AND `ACAO: *` / `ACAO: null` + `ACAC: true`.
- `security.nucleiScan`: validates tags against `^[a-z0-9][a-z0-9-]*$` (prevents leading `-` flag injection), blocks forbidden tags (`dos`, `fuzz`, `intrusive`, `exploit`, `brute-force`, `rce`, `sqli`, `takeover`), restricts severities to `info|low|medium|high|critical`, never passes `-fr`/`-follow-redirects`, runs `execFile("nuclei", ..., { shell: false, timeout, maxBuffer })`.

### 2.4 `@qakit/mobile` (`packages/mobile`)
- Exports `createMobileActions(options?: MobilePluginOptions): ActionDefinition[]` + `AppiumSessionClient`.
- Validates `serverUrl` against `allowedServerBaseUrl` (default `http://127.0.0.1:4723`) via `assertAllowedTargetUrl`; every W3C WebDriver HTTP request (Node `fetch` confined outside `@qakit/core`) uses `redirect: "error"`, `AbortSignal.timeout(timeoutMs)`, and `encodeURIComponent(sessionId)` / `encodeURIComponent(elementId)`.
- Stores active Appium session ID in `ctx.vars.__qakit_mobile_session_id` for full parallel worker isolation.

---

## 3. Independent SA Subagent Cross-Review
- **Reviewer:** Independent `research` subagent (`SA Architecture Reviewer`, conversation `1644ae7d-bde0-4d79-9d96-983a3e59f4d3`)
- **Round 1 Verdict:** `CHANGES_REQUESTED` — caught redirect-based SSRF (`maxRedirects: 0`, `redirects: 0`, `redirect: "error"`), Nuclei tag leading `-` flag injection, Lighthouse 1MB `maxBuffer`, `ctx.baseUrl`, `Set-Cookie` `\n` splitting, and `serverUrl` allowlist / `encodeURIComponent`.
- **Resolution:** All SA findings integrated into Sections 2.1–2.4 above. **SA Gate Resolved → Proceeding to DEV.**
