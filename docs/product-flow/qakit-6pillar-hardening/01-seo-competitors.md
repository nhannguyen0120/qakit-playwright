# Stage 01 — Competitor Benchmark & Positioning (6-Pillar Hardening)

## Competitor Gap Matrix
| Capability | Katalon Studio | Playwright + Allure | Robot Framework | QAKit (Post-Hardening Target) |
| :--- | :--- | :--- | :--- | :--- |
| **Multi-DB Read-Only** | JDBC (manual drivers, read/write risk) |DIY per test | `DatabaseLibrary` (no SQL guard) | 7 engines (SQLite, Postgres, MySQL/MariaDB, MSSQL, Oracle Thin, MongoDB) with fail-closed read-only guards + timeout/row caps |
| **Unified Reporting** | Proprietary HTML/Analytics (paid) | Trace + Allure (Web only) | `log.html` (verbose) | Unified `StepReportPayload` across Studio, Offline HTML, Allure 3, and SARIF 2.1.0 |
| **Mobile + Web + API + Perf + Sec** | Separate paid add-ons | Manual gluing | Separate libraries | Single unified `@qakit/*` registry, cross-engine `LocatorBuilder`, and `$0` CI runtime |

## Differentiation Wedge
- **Zero-cost, local-first, 6-pillar unified platform** where Web, API, 7 Databases, Mobile (Appium 2), Performance (real CWV LCP/CLS/INP + k6 + Lighthouse), and Security (Auth/IDOR/Exposure/OWASP/Nuclei + SARIF) all emit one correlated report contract.
