# Stage 01 — Growth Roadmap Audit, Competitor Distribution Benchmark & SEO Blueprint

> **Initiative:** `qakit` v0.2.0 OSS Launch Readiness & Growth Foundation (grounded in `QAKit_Product_Growth_Roadmap.md`)
> **Goal Slug:** `qakit-growth-launch-readiness`
> **Upstream Baseline:** [qakit-product-revamp/01-seo-competitors.md](../qakit-product-revamp/01-seo-competitors.md) (5-competitor benchmark: Katalon, Robot Framework, Playwright Test, Maestro, BugBug/Octomind/Testim)

---

## 1. Critical Audit of `QAKit_Product_Growth_Roadmap.md` vs. Actual Repository State

We evaluated every phase and deliverable in `QAKit_Product_Growth_Roadmap.md` against the real repository as of `qakit` v0.2.0:

| Roadmap Area | Roadmap Assumption / Requirement | Actual Repo Status Before This Run | Action Required |
| :--- | :--- | :--- | :--- |
| **Phase 0: Product Audit** | Verify README vs. actual CLI/MCP/DB/Security; produce `docs/verified-capabilities.md` & compatibility matrix | Verified internally in `qakit-product-revamp`, but **no public `docs/verified-capabilities.md`** exists yet. | Author `docs/verified-capabilities.md` with exact verified OS, Node, pnpm, Playwright, CLI, MCP (21 tools), DB read-only, and secret redaction proofs. |
| **Phase 1: Discoverability & Docs (Section 9)** | Restructured README + real Studio/Report screenshots + `docs/quickstart.md`, `architecture.md`, `mcp-setup.md`, `troubleshooting.md`, `migration-guide.md`, `faq.md`, `ROADMAP.md`, `BETA_TESTING.md`, `.github/` templates | Only `README.md`, `docs/README.vi.md`, `docs/index.html` exist; **0 real screenshots**, **0 GitHub Issue/PR/Discussion templates**, **0 Section 9 docs**. | Capture 4 real high-res Playwright screenshots of the revamped Studio; build complete Section 9 English OSS docs suite + update `README.md`, `docs/index.html`, and `docs/README.vi.md`. |
| **Phase 2 & 3: Beta & Service Proof** | `BETA_TESTING.md` with 3 concrete tasks + synthetic demo case study (explicitly labeled as sample/demo) | Not present in repo. | Create `BETA_TESTING.md`, `docs/use-cases/multi-layer-ui-api-db.md`, and `docs/case-studies/multi-app-ecommerce-demo.md` (honestly labeled synthetic sample). |
| **Phase 4: Distribution & npm Readiness** | Check package metadata, per-package READMEs, version `0.2.0` + `CHANGELOG.md`, `npm pack --dry-run` (0 secrets/private files), GitHub Actions CI guide | All 6 `packages/*/package.json` are on `0.1.0` with **no `description`, `repository`, `homepage`, `bugs`, `keywords`, `engines`, or per-package `README.md`**. | Bump to `0.2.0`, add full OSS npm metadata + 6 per-package `README.md`s, verify `npm pack --dry-run`, write `docs/ci-github-actions.md`. |
| **P1 Product & Hardening Backlog** | Dashboard execution history & regression trend (Roadmap P1 #6) + 3 Low findings from previous Security/QA audits | Dashboard shows suite table only (no visual regression trend chart); `sql-guard.ts` lacks `\'` escape handling; sidebar `.nav-item` lacks `tabindex="0"` / keyboard activation; step buttons lack `aria-label`. | Add **Dashboard Execution History & Regression Trend** card + harden `sql-guard.ts` (`\'` escape) + fix keyboard/ARIA accessibility. |

---

## 2. Competitor OSS Distribution & Adoption Benchmark (5 Competitors)

| Competitor | First-Run Proof (README / Docs) | Package / Install UX | Community & Contribution Loop | Gap `qakit` Exploits |
| :--- | :--- | :--- | :--- | :--- |
| **Playwright** | Polished docs site, 1-command `npm init playwright`, Trace screenshots | Clean scoped npm packages + official GitHub Actions guide | GitHub Discussions, Discord, Issue forms | Code-first only — no visual studio, YAML, or read-only DB workbench |
| **Maestro** | Clean GIF/screenshots in README, 5-minute quickstart, YAML examples | Single CLI binary + Apache-2.0 local studio | Active Discord + clear `ROADMAP.md` | Mobile-first; web & SQL DB workflows are weak/missing |
| **Robot Framework** | Mature user guide, keyword docs, examples | Python `pip` + separate Node `rfbrowser init` (dual-stack friction) | Large Slack/Forum + structured issue templates | Heavy dual-stack setup + no modern built-in Visual Studio or native MCP |
| **Katalon Studio** | Heavy marketing landing pages, video demos | Large desktop installer + account login wall | Enterprise forums + paid support | Per-seat + CI runtime license tax; zero open-source Git transparency |
| **BugBug / Octomind** | Interactive SaaS landing pages & comparison tables | Browser extension / cloud signup | SaaS support chat | Cloud lock-in, run caps, cannot keep PII/staging DB local |

---

## 3. Differentiation Wedge & Organic Growth Hooks (`unslop`-Checked)
- **Wedge:** `qakit` pairs **Playwright's reliability and Trace Viewer** with **Katalon-style visual authoring, Git-native YAML, read-only SQL verification, and a 21-tool MCP server** — backed by **verifiable proof in the repo** (real Studio screenshots, `docs/verified-capabilities.md`, 0-CVE audit, 100% reproducible local multi-app demo).
- **Primary Search & Discovery Targets:** `open source katalon alternative`, `playwright yaml test runner`, `playwright mcp server qa`, `playwright api database testing`, `local playwright visual studio`.
- **Technical SEO & GEO Alignment:** Embed real verified screenshots with explicit `width`/`height` and descriptive `alt` text into `docs/index.html` and `README.md`, keep `docs/sitemap.xml` accurate, and structure every `docs/*.md` guide Answer-First for both developers and AI answer engines.
