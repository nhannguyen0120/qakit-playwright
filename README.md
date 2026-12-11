# qakit

> **Local-first, AI-agent-ready Playwright testing platform for Web UI, HTTP API, and read-only SQL workflows.**
> Author tests visually in Local Studio or in Git-native YAML. Run them deterministically on Playwright with Allure 3 and Trace Viewer. Connect AI coding agents over MCP — 100% Apache-2.0 open source with **$0 seat fees and $0 CI runtime fees**.

[Quickstart (5 min)](./docs/quickstart.md) · [Verified Capabilities](./docs/verified-capabilities.md) · [MCP Setup](./docs/mcp-setup.md) · [Beta Testing](./BETA_TESTING.md) · [Roadmap](./ROADMAP.md) · [Tiếng Việt](./docs/README.vi.md) · License: **Apache-2.0**

---

## The Problem `qakit` Solves

QA teams today are squeezed between two costly extremes:
- **Commercial low-code tools (Katalon, Testim, BugBug, Octomind):** steep per-seat subscriptions, separate paid CI runtime engines, parallel run caps, and proprietary cloud lock-in.
- **Code-first Playwright:** fast and free, but demands expensive SDET engineering hours and offers no visual studio, declarative YAML layer, or unified read-only database workbench for manual QA teammates.

`qakit` bridges both worlds on top of Microsoft Playwright — keeping every test asset as clean YAML, JSON, and TypeScript directly inside your Git repository.

---

## Visual Proof — Local Visual Studio (`@qakit/studio`)

### Graphite Dark Dashboard (Workspace Health, Quickstart & Execution Regression Trend)
![qakit Studio Dashboard — Graphite Dark](./docs/assets/studio-dashboard.png)

### Editorial Light Theme & Multi-Case YAML Visual Builder
| Editorial Light Theme | Test Case Folder Tree & Live Validation |
| :---: | :---: |
| ![qakit Studio Editorial Light](./docs/assets/studio-light-theme.png) | ![qakit Studio Test Case Editor](./docs/assets/studio-testcase.png) |

### Reports, Official Allure 3 & Embedded Playwright Trace Viewer
![qakit Studio Reports](./docs/assets/studio-report.png)

### Unified Capability Filters, Domain Presets, Cross-Engine Locator Builder & Domain Packs
| Capability Filters & 1-Click Presets | Unified Locator Builder (Web & Mobile) |
| :---: | :---: |
| ![qakit Studio Unified Test Case Editor](./docs/assets/studio-testcase-unified.png) | ![qakit Studio Unified Locator Builder](./docs/assets/studio-locator-builder.png) |

![qakit Studio Domain Packs & CLI Health](./docs/assets/studio-config-domain.png)

---

## Quickstart (60 Seconds)

> **Prerequisites:** Node.js `>= 22.5.0` and `pnpm`

```bash
# 1. Install dependencies & Playwright Chromium
pnpm install
npx playwright install chromium

# 2. Verify lint, build, unit/E2E tests, and the multi-app demo (Storefront UI + API + SQLite + Admin UI)
pnpm lint
pnpm build
pnpm test
pnpm --filter @qakit/example-multi-app-demo demo

# 3. Launch Local Visual Studio on http://127.0.0.1:4320
node packages/cli/dist/index.js studio --config examples/multi-app-demo/qakit.config.ts --port 4320
```

Want to scaffold your own project in 5 minutes? Follow [docs/quickstart.md](./docs/quickstart.md).

---

## Core Use Cases

- **Web UI + HTTP API + Read-Only SQL in One Flow:** Assert checkout in a Storefront UI, verify the REST response via Playwright `APIRequestContext`, and confirm the SQLite/PostgreSQL/MySQL row — with dual-layer read-only SQL guards blocking any write/DDL statement. See [docs/use-cases/multi-layer-ui-api-db.md](./docs/use-cases/multi-layer-ui-api-db.md) and our [Synthetic Multi-App Demo Case Study](./docs/case-studies/multi-app-ecommerce-demo.md).
- **AI-Assisted Authoring, Deterministic CI (`@qakit/mcp`):** Connect Cursor, Claude Code, Antigravity, or VS Code over Stdio or Localhost HTTP (26 tools). Agents inspect live DOM (`session_snapshot`), save verified YAML + `$data`, and update regression suites — while CI runs plain Playwright at **$0 LLM token cost**. See [docs/mcp-setup.md](./docs/mcp-setup.md).
- **Manual-to-Automation Collaboration:** Manual QA authors visually with inline `{$}` variable pickers, **Unified Web + Mobile Locator Builder**, **1-Click Domain Presets**, and Codegen-to-YAML; SDETs own typed App Actions (`actions/*.actions.ts`), `defineDomainPack()` policies, and GitHub Actions CI ([docs/ci-github-actions.md](./docs/ci-github-actions.md)).
- **Unified Plugin & Domain Pack Ecosystem (`docs/plugins.md`):** Opt into Mobile App (`@qakit/mobile` / Appium 2), Performance (`@qakit/perf` / Web Vitals + k6 + Lighthouse), and Security (`@qakit/security` / OWASP + Nuclei) via `QakitPlugin` and `defineDomainPack()`, with per-app capability gating and correlated `runId` / `capability` logs across Core, Studio, CLI, and MCP.

---

## Architecture (Strict 3-Layer Separation)

```mermaid
flowchart LR
  subgraph Assets["3. Test Assets (Your Git Repo)"]
    YAML["Multi-Case YAML<br/>(tests/<domain>/*.yaml)"]
    DATA["$data Modules<br/>(data/*.data.ts)"]
    SUITE["Regression Suites<br/>(suites/*.suite.json)"]
  end

  subgraph Interfaces["2. Visual, CLI & AI Interfaces"]
    STUDIO["@qakit/studio<br/>Localhost 8-Tab Visual Studio"]
    MCP["@qakit/mcp<br/>26-Tool Stdio & Localhost HTTP MCP"]
    CLI["@qakit/cli<br/>init, doctor, schema, validate, run, studio, mcp"]
  end

  subgraph Core["1. @qakit/core (Headless Engine)"]
    REG["Layered Action Registry<br/>(Plugins + Domain Packs + Zod)"]
    PW["Cross-Engine Locator & Runners<br/>(Playwright + Appium + API)"]
    DB["Read-Only DB Adapters<br/>(SQLite / Postgres / MySQL)"]
    REP["Correlated Logger & Reporters<br/>(runId + Allure 3 + HTML + JUnit)"]
  end

  Assets <--> Interfaces
  Interfaces --> Core
```

Read the full breakdown in [docs/architecture.md](./docs/architecture.md).

---

## Documentation Index

| Document | Purpose |
| :--- | :--- |
| [docs/quickstart.md](./docs/quickstart.md) | First passing test in 5 minutes |
| [docs/verified-capabilities.md](./docs/verified-capabilities.md) | Verified OS/Node/CLI/MCP/Security compatibility matrix & known limitations |
| [docs/architecture.md](./docs/architecture.md) | Strict 3-layer architecture & security boundaries |
| [docs/plugins.md](./docs/plugins.md) | Optional plugins: Mobile App (`@qakit/mobile`), Performance (`@qakit/perf`), Security (`@qakit/security`) |
| [docs/mcp-setup.md](./docs/mcp-setup.md) | Stdio & Localhost HTTP MCP setup for AI coding agents |
| [docs/ci-github-actions.md](./docs/ci-github-actions.md) | Production GitHub Actions workflow & parallel sharding |
| [docs/migration-guide.md](./docs/migration-guide.md) | Migrating from Katalon, Robot Framework, or raw Playwright |
| [docs/troubleshooting.md](./docs/troubleshooting.md) | Common setup & Windows/Playwright/SQL fixes |
| [docs/faq.md](./docs/faq.md) | Licensing, privacy, read-only DB, and CI token cost answers |
| [BETA_TESTING.md](./BETA_TESTING.md) | Join the 15-minute Beta Tester program |
| [ROADMAP.md](./ROADMAP.md) | Public v0.2.0 shipped features & v0.3.0 plan |

---

## Contributing & Security

- Contributions are welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md) and [CHANGELOG.md](./CHANGELOG.md).
- For security disclosures, read [SECURITY.md](./SECURITY.md).
- Licensed under the **Apache License, Version 2.0** ([LICENSE](./LICENSE)).
