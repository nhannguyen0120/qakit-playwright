---
description: Core architecture boundaries, clean-room OSS rules, and coding standards for the Playwright Keyword-Driven + MCP Testing Framework.
---

# Project Rules & Architecture Boundaries

## 1. Clean-Room Open Source Hygiene
- All code, schemas, examples, and documentation in this repository must be authored clean-room for public Open Source release.
- Never hardcode internal company names, private URLs, proprietary selectors, or real credentials.

## 2. Strict 3-Layer Separation
Maintain hard boundaries between the three layers:
1. **`core` (Engine + Action SDK + CLI):**
   - Headless, zero dependency on `studio` or any frontend package.
   - Separates the reusable **Engine** (Playwright UI runner, Playwright `APIRequestContext` runner, read-only DB runner, YAML/Suite parser, `$data` resolver, Action Registry) from **User App Actions** (registered per target app on top of Global actions).
   - **Playwright-Native Abstraction:** All browser automation, assertions, network interception, storage/cookies, tracing, and HTTP API testing in `core` MUST use the `playwright` library (`Page`, `Locator`, `BrowserContext`, `APIRequestContext`, `tracing`) — never hand-roll raw `fetch` or manual DOM/polling loops.
   - Every Action must declare a strict parameter schema (Zod / JSON Schema) as the single source of truth for runtime validation, Studio form generation, and MCP tool schemas.
2. **`studio` (Local Web App):**
   - Visual authoring, recording, action selection (scoped by Global + selected App), `$data` binding, and local test execution viewer.
   - Never embed Playwright execution logic directly in frontend code; always communicate with `core` via its local API/WebSocket bridge.
   - All edits must round-trip cleanly to YAML test cases and JSON test suites on disk.
3. **`test-asset` (User Workspace / Examples):**
   - Contains declarative YAML test cases, JSON test suites, `.js`/`.ts` test data modules (`$data`), and app-scoped action definitions.
   - YAML files must remain strictly declarative (selecting registered actions + passing inputs/`$data`); never turn YAML into a programming language with complex control flow.

## 3. Database & AI Safety
- All DB adapters and MCP DB tools must enforce **read-only** execution by default (query validation + read-only credentials).
- Never allow AI agents via MCP to execute destructive DB statements or target production environments.
- Always install the **latest stable** versions of dependencies and pass a dependency vulnerability audit (0 High/Critical CVEs) before completing changes.

## 4. Engineering Standards
- Prefer TypeScript strict mode (`strict: true`), minimal dependencies, and YAGNI (avoid premature abstractions).
- Always pass `pnpm lint` (Biome: 0 errors, 0 warnings), `pnpm build`, `pnpm test`, and `pnpm audit` before completing any change.
- Use Conventional Commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`) for automated OSS changelogs.
- Every CLI error or YAML validation failure must include the file path, step index/name, and an actionable fix hint.
