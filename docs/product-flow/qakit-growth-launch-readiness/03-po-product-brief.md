# Stage 03 — PO Product Brief & Prioritized Scope (`qakit` v0.2.0 Launch Readiness)

> **Initiative:** `qakit` v0.2.0 In-Repo OSS Launch Readiness (`QAKit_Product_Growth_Roadmap.md`)
> **Upstream Inputs:** [01-seo-competitors.md](./01-seo-competitors.md), [02-pm-roadmap.md](./02-pm-roadmap.md)

---

## Product Brief

- **Target Personas:**
  1. **Evaluating QA Engineer / SDET (First-Time Visitor):** Lands on GitHub/docs, scans README in 30 seconds, wants real screenshots, verified capabilities, and a 5-minute quickstart.
  2. **Beta Tester (Phase 2):** Wants a clear 3-task checklist (`BETA_TESTING.md`) and structured GitHub Issue/Discussion forms to report friction.
  3. **Agency / Technical Buyer (Phase 3):** Evaluates `qakit` through a transparent, reproducible demo case study and CI/CD integration guide.
- **Value Proposition (`unslop`-Checked):**
  > **A verifiable, local-first Playwright testing platform — backed by real screenshots, tested CLI/MCP recipes, read-only SQL guarantees, and 0.2.0 npm-ready packages.**

---

## Prioritized Scope (MoSCoW)

| Item | MoSCoW | Source in Roadmap / Audit |
| :--- | :---: | :--- |
| **Dashboard Execution History & Regression Trend** (`@qakit/studio`) | **Must** | Roadmap P1 #6 |
| **SQL Guard `\'` Lexer Hardening + Accessibility Polish** (`sql-guard.ts`, `markup.ts`, `client.ts`) | **Must** | Stage 08/09 Backlog (`LOW-01`, `QA-02`, `QA-03`) |
| **4 Real High-Res Studio PNG Screenshots (`docs/assets/`)** | **Must** | Roadmap Phase 1 / P0 #3 + User Q2 |
| **Full Section 9 English Docs Suite + Revamped `README.md` + `docs/README.vi.md` + `docs/index.html` screenshot** | **Must** | Roadmap Phase 0, 1, 2, 3, Section 9 + User Q1, Q4 |
| **GitHub Community Templates** (`.github/ISSUE_TEMPLATE/*`, `PULL_REQUEST_TEMPLATE.md`, `DISCUSSION_TEMPLATE/beta-feedback.yml`) | **Must** | Roadmap Phase 1, Section 9 |
| **v0.2.0 Version Sync + OSS npm Metadata + 6 Per-Package `README.md` + `npm pack --dry-run` + `CHANGELOG.md`** | **Must** | Roadmap Phase 4 + User Q3 |
| **External Actions** (`npm publish`, posting to Discord/Reddit/Upwork, configuring GitHub repo settings via web UI) | **Won't (Out of Scope)** | External/destructive actions outside local repo |

---

## Success Metrics
1. **Verification Proof:** 100% of CLI commands, MCP tools, DB read-only guards, and `npm pack --dry-run` archives verified with zero errors and zero leaked files.
2. **Test & Security Green:** `pnpm lint` (0 err/warn), `pnpm build`, `pnpm test` (100% pass including new `sql-guard` + trend tests), `multi-app-demo` E2E pass, `pnpm audit` (0 CVEs).
3. **Subagent Gate Sign-Off:** Independent `PASS`/`GO` verdicts at SA, DEV, TEST, and SECURITY AUDIT gates.
