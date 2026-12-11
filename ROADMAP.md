# Public Roadmap — `qakit`

`qakit` follows a local-first, Apache-2.0 open-source roadmap driven by verified QA needs rather than speculative cloud bloat.

## Shipped (`v0.2.0`)
- Playwright-native `@qakit/core` engine (UI `LocatorBuilder`, `APIRequestContext`, read-only SQLite/Postgres/MySQL, parallel workers, CI sharding, Allure 3 + HTML + JUnit + JSON reporters)
- Modular **Local Visual Studio** (`@qakit/studio`): Graphite Dark & Editorial Light themes, Workspace Health strip, Dashboard Regression Trend, zero native `prompt()`/`confirm()`, Live Validation Pill, Playwright Codegen-to-YAML, embedded Allure 3 & Playwright Trace Viewer, 1-click Markdown Failure Summary
- **26-tool Domain-Aware MCP Server** (`@qakit/mcp`) over Stdio & Localhost HTTP
- Dual-layer read-only SQL guard (including fail-closed `\'` rejection), workspace path guard, and secret redaction
- Verified capabilities matrix, 5-minute quickstart, MCP setup recipes, GitHub Actions CI guide, and 0.2.0 npm-ready package metadata

## Next (`v0.3.0` — Driven by Beta Feedback)
- Publish `@qakit/*` packages to npm registry after beta sign-off
- Companion GitHub Action (`qakit-action`) for 1-line setup, validation, run, and report upload
- Per-request CSP nonces on Studio HTML (`GET /`) and pinned SHA actions in CI
- Katalon / Robot Framework migration helper CLI (prioritized if requested by beta teams)

## Explicitly Out of Scope (Until Validated by Real Demand)
- Multi-tenant hosted SaaS dashboard or proprietary cloud lock-in
- Native iOS/Android mobile binary automation
