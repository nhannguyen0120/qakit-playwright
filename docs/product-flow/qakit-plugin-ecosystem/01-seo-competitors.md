# Stage 01 — Competitor Benchmark & Plugin Ecosystem Strategy (`qakit-plugin-ecosystem`)

> **Goal:** Extend `qakit` cleanly to cover **Mobile App**, **Performance Testing**, and **Security Testing** via **optional OSS plugin packages** (`@qakit/mobile`, `@qakit/perf`, `@qakit/security`) wrapping best-in-class open-source engines — keeping `@qakit/core` lightweight and Apache-2.0 clean.

---

## 1. Competitor Benchmark Matrix (All-in-One vs. Specialist Tools)

| Competitor | Mobile App | Performance | Security (DAST) | Unified YAML + Studio + MCP | Pricing / Lock-in |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Katalon Studio** | Appium wrapper (built-in) | Separate / limited | None native | Desktop IDE (proprietary) | ~$150+/seat + paid KRE CI |
| **Maestro** | Strong (Android/iOS) | None | None | YAML + Studio (mobile-first) | Cloud $250/mobile slot |
| **Grafana k6** | None | Industry-leading Load/Stress | None | JS scripts only (no QA Studio) | OSS CLI (AGPL-3.0) + Grafana Cloud |
| **ProjectDiscovery Nuclei / OWASP ZAP** | None | None | Industry-leading DAST | Security-only CLI/UI | OSS (MIT / Apache-2.0) |
| **`qakit` + Optional Plugins** | **Appium 2 (W3C WebDriver)** via `@qakit/mobile` | **k6 (Load) + Lighthouse/CDP (Web Vitals)** via `@qakit/perf` | **Nuclei (DAST) + Playwright Passive OWASP** via `@qakit/security` | **1 YAML format, 1 Visual Studio, 1 Allure 3 Report, 1 MCP server** | **100% Apache-2.0, local-first, $0 seat/CI fees** |

---

## 2. Differentiation Wedge (`unslop`-Checked)
- **Never reinvent heavy engines:** `qakit` orchestrates proven industry engines (**Playwright**, **Appium 2**, **k6**, **Lighthouse**, **Nuclei**) behind one typed Action SDK (`defineAction` + Zod), one Git-native YAML format, and one Allure 3 report.
- **Zero core bloat:** Teams testing only Web/API/DB install `@qakit/core` with **0 mobile, load, or DAST dependencies**. Teams needing Mobile, Perf, or Security opt in per package (`@qakit/mobile`, `@qakit/perf`, `@qakit/security`).
- **Safe by Default:** Every active plugin enforces a strict **Target Origin Allowlist** (`assertAllowedTargetUrl`) against `qakit.config.ts` plus safe defaults (`k6` <= 50 VUs / <= 60s; `Nuclei` blocks `dos`/`fuzz`/`intrusive`/`exploit` tags).
