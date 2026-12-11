# Stage 03 — PO Product Brief & MoSCoW Scope (`qakit-plugin-ecosystem`)

> **Upstream Inputs:** [01-seo-competitors.md](./01-seo-competitors.md), [02-pm-roadmap.md](./02-pm-roadmap.md)

---

## Product Brief
- **Target Personas:** Full-stack QA Engineers, SDETs, and DevSecOps leads who want Web UI, API, Read-Only DB, Mobile App, Performance, and Security checks orchestrated in **one Git-native YAML suite** without bloating `@qakit/core`.
- **Value Proposition (`unslop`-Checked):**
  > **Opt-in plugin packages (`@qakit/perf`, `@qakit/security`, `@qakit/mobile`) that wrap k6, Lighthouse, Nuclei, and Appium 2 inside qakit's typed YAML Action SDK — with strict target allowlists and zero bloat in `@qakit/core`.**

## MoSCoW Scope
- **Must Have:**
  - `assertAllowedTargetUrl` in `@qakit/core` (origin allowlist + `http:`/`https:` only).
  - `@qakit/perf` (`perf.webVitals`, `perf.lighthouse`, `perf.k6Load` with safety caps `vus <= 50`, `durationSec <= 60`).
  - `@qakit/security` (`security.auditHeaders`, `security.auditCookies`, `security.auditCors`, `security.nucleiScan` blocking intrusive/DoS tags).
  - `@qakit/mobile` (Appium 2 W3C WebDriver session + `mobile.tap`, `mobile.fill`, `mobile.assertText`, `mobile.assertVisible`, `mobile.screenshot`, `mobile.closeSession`).
  - Optional binary detection (`k6`, `nuclei`, `appium`) in `GET /api/health` and `qakit doctor` + `docs/plugins.md`.
  - 100% automated tests + `npm pack --dry-run` clean on all 9 packages.
- **Explicitly Out of Scope (Won't):**
  - Bundling `k6`, `nuclei`, or `appium` binaries inside npm tarballs.
  - Cloud device farms or distributed multi-node load generators.
