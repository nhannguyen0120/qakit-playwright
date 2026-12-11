# Unified System Abstraction Plan — Capabilities, Cross-Engine LocatorBuilder & Correlated Logging

> **Scope:** Full-system unification across `@qakit/core`, `@qakit/perf`, `@qakit/security`, `@qakit/mobile`, `@qakit/studio`, `@qakit/mcp`, and `@qakit/cli`.
> **Methodology:** `/graphify` (Graph-First Impact & Blast-Radius Analysis) + `/product-studio` (3-Layer Separation, Zero New Third-Party Dependencies).

---

## 1. Graphify — Dependency & Blast-Radius Map

### Hub Nodes (High Fan-In / Fan-Out)
| Hub Module | Layer | Direct Callers (Blast Radius) | Boundary Invariant |
| :--- | :---: | :--- | :--- |
| `packages/core/src/actions/types.ts` & `registry.ts` | L1 (`core`) | `core` builtins, `perf`, `security`, `mobile`, `studio` (`/api/actions`), `mcp` (`list_actions`), `cli` (`list-actions`, `validate`) | All new metadata fields (`capability`, `label`, `riskLevel`, `presets`) MUST be optional or auto-inferred for 100% backward compatibility. |
| `packages/core/src/adapters/locator-builder.ts` | L1 (`core`) | `core` (`ui-adapter.ts`, `builtins-ui.ts`), `mobile` (migrating from `MobileLocatorSchema`), `studio` (`#loc-backdrop` Visual Locator Builder), `mcp` (`session_snapshot`) | `LocatorDescriptor` stays pure JSON-serializable data; Playwright resolver (`resolvePlaywrightLocator`) and Appium resolver (`resolveAppiumLocator`) stay cleanly separated so `@qakit/core` never imports Appium drivers. |
| `packages/core/src/logger.ts` | L1 (`core`) | `core` (`test-runner`, `suite-runner`, `ui-adapter`, `api-adapter`), `perf`, `security`, `mobile`, `studio` (`server.ts` SSE stream), `mcp` (`server.ts`), `cli` (`index.ts`) | `QakitLogger` keeps `stderr` default (never pollutes MCP `stdout` or CLI JSON) and enforces `redactSecrets()` on every log entry. |
| `packages/core/src/config.ts` | L1 (`core`) | `cli`, `studio`, `mcp`, `examples/*` | `plugins[]`, `domainPacks[]`, and `apps[id].capabilities` are additive optional fields on `QakitConfig` / `AppTargetConfig`. |

---

## 2. Pillar 1 — Unified Capability, Plugin & Domain Pack Abstraction

### Core Contracts (`@qakit/core`)
- **`CapabilityId`:** `"ui" | "api" | "db" | "mobile" | "perf" | "security" | "domain"`
- **Enriched `ActionDefinition` & `ActionSchemaMetadata`:**
  - `capability?: CapabilityId` (auto-inferred from prefix `ui.`/`api.`/`db.`/`mobile.`/`perf.`/`security.` when omitted)
  - `label?: string` (friendly Studio label, e.g. `"k6 HTTP Load Test"`)
  - `riskLevel?: "safe" | "active"`
  - `presets?: Record<string, Record<string, unknown>>` (1-click parameter templates in Studio)
- **`QakitPlugin`:** `{ id, capability, version, actions: ActionDefinition[] }` — exported as `perfPlugin()`, `securityPlugin()`, `mobilePlugin()` alongside existing `create*Actions()` for zero breaking changes.
- **`defineDomainPack({ domain, appId, capabilities?, defaultWith?, presets?, actions? })`:**
  - Lets any team customize defaults/presets per domain (e.g., *Fintech*, *E-commerce*, *Healthcare*) without modifying core/plugin source.
  - `ActionRegistry.getForApp(appId)` respects `AppTargetConfig.capabilities` allowlist when configured, so Studio and MCP only display relevant capabilities for the selected App.

---

## 3. Pillar 2 — Unified Cross-Engine `LocatorBuilder` (Playwright + Appium 2 + Studio UI)

### Unified `LocatorDescriptor` (`packages/core/src/adapters/locator-builder.ts`)
Extend `by` cleanly to support both Web (Playwright) and Native Mobile (Appium 2 W3C) in **one single schema & fluent builder**:
- **Universal / Cross-Engine:** `testId` (Playwright `getByTestId` / Appium `accessibility id` or `id`), `xpath`, `text` (Playwright `getByText` / Appium Android/iOS text match)
- **Web (Playwright):** `role`, `label`, `placeholder`, `altText`, `title`, `css`, `locator` (+ `frame`, `has`, `hasNot`, `nth`, `chain`)
- **Mobile (Appium 2):** `accessibilityId`, `id`, `className`, `androidUiAutomator`, `iosPredicate`
- **New Pure Resolver:** `resolveAppiumLocator(input: LocatorInput): { using: string; value: string }` exported from `@qakit/core` (0 external deps!).
- **`@qakit/mobile` Upgrade:** `mobile.tap`, `mobile.fill`, `mobile.assertText`, `mobile.assertVisible` accept unified `selector: LocatorInput` (while staying backward-compatible with `{ using, value }`!).
- **Studio Visual Locator Builder (`#loc-backdrop`):** Adds Engine Mode toggle (`Web (Playwright)` | `Mobile (Appium 2)`) and strategy dropdown covering all unified strategies — click `⌖` on ANY Web or Mobile step to build a typed locator visually!

---

## 4. Pillar 3 — Correlated System-Wide Structured Logging (`QakitLogger`)

### Unified `LoggerContext` & Log Correlation
Extend `LoggerContext` in `packages/core/src/logger.ts`:
```ts
export type SystemLayer = "core" | "plugin" | "studio" | "mcp" | "cli";

export interface LoggerContext {
  readonly runId?: string;        // Shared correlation ID across Suite -> Test -> Step -> Plugin -> Studio SSE
  readonly layer?: SystemLayer;   // Origin subsystem
  readonly capability?: string;   // ui | api | db | mobile | perf | security | domain
  readonly appId?: string;
  readonly workerId?: string;
  readonly sessionId?: string;
  readonly actionId?: string;
  readonly stepIndex?: number;
}
```
- **End-to-End Linkage:**
  1. `TestRunner` / `SuiteRunner` generates a `runId` (UUID) and passes `ctx.logger.child({ runId, layer: "core", capability, appId, workerId, actionId, stepIndex })` into every step (Core + `@qakit/perf` + `@qakit/security` + `@qakit/mobile`).
  2. `RunEvent` emits structured log/step events tagged with `runId` + `capability`.
  3. Studio SSE (`/api/run/stream`) and Report view display `[PERF]`, `[SEC]`, `[MOBILE]`, `[UI]`, `[API]`, `[DB]` capability chips + `runId` correlation filter!
  4. MCP server (`@qakit/mcp`) logs every tool invocation with `{ layer: "mcp", sessionId, appId, actionId }` to `stderr` (keeping `stdout` 100% pure JSON-RPC) with automatic `redactSecrets()`.

---

## 5. Vertical Execution Roadmap (4 Clean Slices)
1. **Slice 1 (`@qakit/core`):** Enriched `ActionRegistry` + `QakitPlugin` + `defineDomainPack()` + unified `LocatorBuilder` (`resolveAppiumLocator`) + correlated `QakitLogger` (`runId`, `layer`, `capability`).
2. **Slice 2 (`@qakit/perf`, `@qakit/security`, `@qakit/mobile`):** Export `perfPlugin()`, `securityPlugin()`, `mobilePlugin()` with `capability`/`label`/`riskLevel`/`presets`, adopt unified `LocatorInput` in `@qakit/mobile`, and emit correlated `ctx.logger` logs.
3. **Slice 3 (`@qakit/studio`, `@qakit/mcp`, `@qakit/cli`):** Studio Capability Filter Pills + 1-Click Preset Picker in Test Case Builder, unified Web/Mobile Visual Locator Builder (`#loc-backdrop`), Capability Badges + `runId` in Reports/SSE, Domain Pack showcase in `examples/multi-app-demo`.
4. **Slice 4 (Full Verification & 4 Independent Subagent Cross-Reviews):** `pnpm lint`, `pnpm build`, `pnpm test`, `multi-app-demo`, `npm pack --dry-run`, plus independent SA / DEV / TEST / SECURITY AUDIT reviews.
