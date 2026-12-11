# Stage 02 — PM Release Plan, Roadmap & Risk Register

> **Product:** `qakit` v0.2.0 Revamp ("Local-First Playwright Studio & AI-Agent Testing Platform")
> **Upstream Input:** [01-seo-competitors.md](./01-seo-competitors.md)

---

## Release Plan: `qakit` v0.2.0 — Studio Craft, Reliability & Organic Readiness

- **Goal & Target Outcome:** Transform `qakit` from a technically capable v0.1.0 engineering prototype into a polished, trustworthy, zero-friction open-source testing product that manual QA testers, SDETs, and agencies can install, understand in <5 seconds, run their first passing multi-layer test in <60 seconds, and adopt cleanly in CI without license fees.

### Vertical Slices / Milestones

1. **M1 — Studio UI/UX & Architecture Revamp (`@qakit/studio`)**
   - **Deliverable:** Modularize the 2,362-line `ui.ts` monolith (`styles.ts`, `markup.ts`, `client.ts` or cohesive modules); revamp visual design system per `uiux-orchestrator` (editorial light + refined dark themes, decluttered top bar with Run Settings popover, icon-led sidebar navigation, zero `window.prompt()`/`window.confirm()` dialogs replaced by accessible in-app modals, 5-state component discipline, Dashboard Quickstart Strip, Test Case Live Validation badge & Step Duplicate, Report 1-click Markdown Failure Summary).
   - **Owner:** UI/UX Designer → SA → DEV
   - **Exit Criteria:** All 8 Studio tabs work end-to-end, dogfooding E2E passes, `impeccable` + `unslop` audit passes, zero blocking native dialogs.

2. **M2 — Workspace Health & Test Suite Stability (`@qakit/studio` + `@qakit/core`)**
   - **Deliverable:** Add `GET /api/health` endpoint in Studio exposing live workspace readiness (Node version, Playwright browser binary presence, configured apps/DBs, test/suite counts) surfaced in Studio Dashboard; fix the 2 baseline flaky 5000ms Vitest timeouts in `packages/core/test/locator-and-parallel.test.ts` and `packages/core/test/p0-p1-features.test.ts`.
   - **Owner:** SA → DEV → QA
   - **Exit Criteria:** `pnpm lint`, `pnpm build`, and `pnpm test` pass 100% deterministically across all 7 workspace packages.

3. **M3 — Public Product Showcase & Technical SEO (`docs/index.html` + Docs Polish)**
   - **Deliverable:** Clean, fast, zero-dependency static showcase & quickstart page (`docs/index.html`, ready for GitHub Pages) with single `H1`, 60s Quickstart, 5-competitor honest comparison matrix, architecture diagram, `SoftwareApplication` + `FAQPage` JSON-LD, Open Graph/Twitter cards, `robots.txt` + `sitemap.xml` templates, and `unslop`-clean copy.
   - **Owner:** UI/UX Designer → DEV → QA
   - **Exit Criteria:** Passes `seo-growth` Technical SEO checklist, `unslop` copy check, and live browser visual verification.

4. **M4 — Independent Verification & Security Sign-Off (Future v0.3+ Parked)**
   - **Deliverable:** Full RTM QA Sign-Off (`08-qa-signoff.md`) + Multi-phase Security Audit (`09-security-audit.md`) with independent subagent cross-reviews at SA, DEV, TEST, and SECURITY AUDIT gates.
   - **Deferred to v0.3+ (Out of Current Slice):** VS Code extension marketplace package, Katalon Groovy-to-YAML automated importer CLI, community plugin registry.

---

## Dependencies & Critical Path

```text
01-seo-competitors.md
   └─► 02-pm-roadmap.md ─► 03-po-product-brief.md
          └─► 04-uiux-design-spec.md (CRITICAL PATH: locks Studio + Showcase tokens & flows)
                 └─► 05-ba-requirements.md (FR/NFR + Gherkin AC)
                        └─► 06-sa-architecture.md + Independent SA Subagent Review
                               └─► 07-dev-implementation.md + Independent DEV Subagent Review
                                      └─► 08-qa-signoff.md (E2E/Browser + Subagent Review)
                                             └─► 09-security-audit.md (Independent Verifier Subagent)
```

---

## Risk Register

| Risk | Likelihood | Impact | Mitigation | Owner |
| :--- | :---: | :---: | :--- | :--- |
| **Breaking existing Studio API or dogfood E2E selectors** (`#global-browser`, `[data-nav='testcase']`, `#btn-tc-folder`, `#btn-copy-mcp-stdio`) during UI revamp | Medium | High | Preserve stable DOM IDs / `data-nav` attributes inside the new layout & Run Settings popover; run `dogfood-studio.test.ts` + expanded browser E2E on every change. | SA / DEV |
| **XSS / DOM Injection in revamped Studio UI** when rendering user YAML, folder names, DB rows, or Markdown summaries | Medium | Critical | Enforce strict `escapeHtml()` on every dynamic interpolation, zero `eval`/`new Function`, strict CSP header on Studio HTML, and independent Security Audit verification. | SA / SEC |
| **Monolith split breaks ESM build or `packages/studio` exports** | Low | Medium | Keep public export `startStudioServer` & `renderStudioHtml` unchanged in `packages/studio/src/index.ts`; verify `pnpm build` and `packages/cli` integration. | SA / DEV |
| **Playwright tests flake under Windows parallel Vitest workers** | High (observed in audit) | High | Set explicit realistic timeouts (20s) for browser-launching integration tests in `packages/core/test/` without weakening any assertions. | DEV / QA |
| **UI revamp looks generic / "AI-slop"** | Medium | Medium | Strictly execute `uiux-orchestrator` (`ui-ux-pro-max` + `impeccable` + `unslop`) and visually verify live rendered Studio & Showcase in the built-in browser. | UI/UX / QA |

---

## Go-Live Checklist
- [ ] `03-po-product-brief.md` scope & KPIs locked
- [ ] `04-uiux-design-spec.md` approved (Studio + Public Showcase)
- [ ] `05-ba-requirements.md` Gherkin `AC-*` complete
- [ ] `06-sa-architecture.md` ADR approved + Independent SA Subagent Review `PASS`
- [ ] `07-dev-implementation.md` green (`pnpm lint`, `pnpm build`, `pnpm test`, `pnpm audit`) + Independent DEV Subagent Review `PASS`
- [ ] `08-qa-signoff.md` 100% RTM + live browser E2E + UI/UX & SEO checks `GO`
- [ ] `09-security-audit.md` 0 Critical/High confirmed findings + Independent Verifier Subagent `PASS`
