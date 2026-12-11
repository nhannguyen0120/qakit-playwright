# Stage 02 — PM Release Plan & Risk Register (`qakit-plugin-ecosystem`)

> **Release Slice:** `v0.2.0` Optional Plugin Ecosystem (`@qakit/perf`, `@qakit/security`, `@qakit/mobile`)
> **Upstream Input:** [01-seo-competitors.md](./01-seo-competitors.md)

---

## Vertical Slices
1. **M1 — Shared Target Safety Guard (`@qakit/core`):** Add `assertAllowedTargetUrl(targetUrl, allowedBaseUrl)` in `packages/core/src/security/target-guard.ts` (zero new dependencies).
2. **M2 — `@qakit/perf` (`packages/perf`):** `perf.webVitals` (Playwright Navigation/LCP/FCP/TTFB), `perf.lighthouse` (optional Lighthouse CLI wrapper), `perf.k6Load` (k6 CLI wrapper with VU <= 50 & duration <= 60s safety caps).
3. **M3 — `@qakit/security` (`packages/security`):** `security.auditHeaders`, `security.auditCookies`, `security.auditCors` (Playwright `APIRequestContext` passive OWASP checks), `security.nucleiScan` (Nuclei CLI wrapper blocking destructive tags `dos`/`fuzz`/`intrusive`/`exploit`/`brute-force`/`rce`).
4. **M4 — `@qakit/mobile` (`packages/mobile`):** Appium 2 W3C WebDriver protocol adapter (`mobile.startSession`, `mobile.tap`, `mobile.fill`, `mobile.assertText`, `mobile.assertVisible`, `mobile.screenshot`, `mobile.closeSession`) — zero heavy native deps, 100% testable against a local mock Appium 2 server.
5. **M5 — Doctor / Studio Health & Docs:** Surface optional binary readiness (`k6`, `nuclei`, `appium`) cleanly in `qakit doctor` and Studio `GET /api/health`, add `docs/plugins.md`, and verify `npm pack --dry-run` on all 9 packages.

---

## Risk Register
| Risk | Impact | Mitigation |
| :--- | :---: | :--- |
| **Command injection when invoking `k6`, `nuclei`, or `lighthouse` CLI** | Critical | Use `execFile` with `shell: false`, strict Zod schemas, regex allowlists on tags/severities/URLs, never interpolate user strings into shell commands. |
| **SSRF / scanning or load-testing unauthorized external domains** | Critical | Every plugin action validates target URLs through `assertAllowedTargetUrl(targetUrl, app.baseUrl)` — rejects cross-origin targets and non-`http:`/`https:` schemes. |
| **AGPL-3.0 license contamination from `k6`** | High | Invoke `k6` strictly as an optional user-installed external CLI binary (`execFile("k6", ...)`), never bundle or link k6 code. |
| **CI failures when optional `k6`/`nuclei`/`appium` binaries aren't installed** | High | Every plugin supports injectable executors/mock servers for 100% deterministic unit/integration tests; `qakit doctor` reports optional binaries as informational, never failing core builds. |
