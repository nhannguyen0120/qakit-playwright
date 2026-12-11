# Stage 05 — Business Analyst Requirements Specification (`qakit-plugin-ecosystem`)

## Functional Requirements & Gherkin Acceptance Criteria

### FR-01 — Shared Target Origin Allowlist Guard (`@qakit/core`)
- **AC-01.1:** Given `allowedBaseUrl = "http://127.0.0.1:4310"` and relative path `"/checkout"` or same-origin URL `"http://127.0.0.1:4310/api/orders"`, when `assertAllowedTargetUrl()` runs, then it resolves and returns the full URL cleanly.
- **AC-01.2:** Given a cross-origin URL `"https://evil.example/admin"` or non-HTTP scheme `"file:///etc/passwd"`, when `assertAllowedTargetUrl()` runs, then it throws a clear security error blocking SSRF / unauthorized targets.

### FR-02 — Performance Plugin (`@qakit/perf`)
- **AC-02.1 (`perf.webVitals`):** Runs on active Playwright `Page`, collects Navigation/Paint timing (`ttfbMs`, `fcpMs`, `domContentLoadedMs`, `loadMs`), and fails cleanly when configured thresholds (`maxTtfbMs`, `maxLoadMs`, `maxFcpMs`) are exceeded.
- **AC-02.2 (`perf.k6Load`):** Validates target URL against app `baseUrl`, enforces safety caps (`vus <= 50`, `durationSec <= 60` by default), generates a safe k6 script with `JSON.stringify` (zero raw template interpolation), invokes `k6` via `execFile` (`shell: false`), parses summary JSON (`p95Ms`, `errorRate`, `requests`), and fails if thresholds (`maxP95Ms`, `maxErrorRate`) are breached.
- **AC-02.3 (`perf.lighthouse`):** Validates target URL against app `baseUrl`, invokes `lighthouse` CLI (`shell: false`, `--output=json`), parses category scores & CWV metrics, and asserts `minPerformanceScore`.

### FR-03 — Security Plugin (`@qakit/security`)
- **AC-03.1 (`security.auditHeaders`, `security.auditCookies`, `security.auditCors`):** Executes via Playwright `APIRequestContext` on allowlisted target URL; detects missing security headers (`content-security-policy`, `x-content-type-options`, `x-frame-options`/`frame-ancestors`, `referrer-policy`, optional `strict-transport-security`), insecure cookies (missing `HttpOnly`/`Secure`/`SameSite`), and unsafe CORS credential reflection (`evil.example` + `Access-Control-Allow-Credentials: true`).
- **AC-03.2 (`security.nucleiScan`):** Validates target URL against app `baseUrl`, rejects forbidden intrusive/destructive tags (`dos`, `fuzz`, `intrusive`, `exploit`, `brute-force`, `rce`) and invalid tag characters, invokes `nuclei` via `execFile` (`shell: false`), parses JSONL findings, and fails if any finding meets or exceeds `failOnSeverity`.

### FR-04 — Mobile App Plugin (`@qakit/mobile` — Appium 2 W3C WebDriver)
- **AC-04.1:** Provides `createMobileActions({ serverUrl })` exporting `mobile.startSession`, `mobile.tap`, `mobile.fill`, `mobile.assertText`, `mobile.assertVisible`, `mobile.screenshot`, and `mobile.closeSession` communicating over standard W3C WebDriver / Appium 2 HTTP protocol (`http://127.0.0.1:4723` default).
- **AC-04.2:** Rejects non-HTTP/cross-origin server URLs via `assertAllowedTargetUrl`, supports standard Appium 2 locator strategies (`accessibility id`, `id`, `xpath`, `-android uiautomator`, `-ios predicate string`), and passes full end-to-end integration tests against a local mock Appium 2 W3C server.

### FR-05 — Doctor, Studio Health & Plugin Docs
- **AC-05.1:** `GET /api/health` includes `plugins: { k6Installed, nucleiInstalled, appiumInstalled }` (booleans only, zero host paths) and `qakit doctor` reports optional plugin binary availability without failing core checks.
- **AC-05.2:** `docs/plugins.md` documents all 3 plugins cleanly, and all 9 workspace packages pass `pnpm lint`, `pnpm build`, `pnpm test`, `pnpm audit`, and `npm pack --dry-run`.
