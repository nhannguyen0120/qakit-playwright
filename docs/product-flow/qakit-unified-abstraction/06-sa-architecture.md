# Stage 06 — Solution Architecture & Contracts (`qakit-unified-abstraction`)

## 1. Core Contracts (`@qakit/core`)
- **Capability & Plugin Types (`src/actions/types.ts`):**
  - `export type CapabilityId = "ui" | "api" | "db" | "mobile" | "perf" | "security" | "domain";`
  - `export interface QakitPlugin { readonly id: string; readonly capability: CapabilityId; readonly version: string; readonly actions: readonly ActionDefinition[]; }`
  - `export interface DomainPack { readonly domain: string; readonly appId?: string; readonly description?: string; readonly capabilities?: readonly CapabilityId[]; readonly defaultWith?: Readonly<Record<string, Record<string, unknown>>>; readonly presets?: Readonly<Record<string, Record<string, Record<string, unknown>>>>; readonly actions?: readonly ActionDefinition[]; }`
  - `export function defineDomainPack(pack: DomainPack): DomainPack`
- **ActionRegistry (`src/actions/registry.ts`):**
  - Registers builtin actions, `config.plugins[].actions`, `config.domainPacks[].actions`, and `config.actions`.
  - Applies `app.capabilities` filtering in `getForApp(appId)` (and `resolve(appId, actionId)` throws a clear `SCOPE_VIOLATION` capability hint if disabled for that app).
  - **Cache Isolation:** Uses `baseJsonSchemaCache` (`Map<string, Record<string, unknown>>` keyed by `action.id`) for expensive `z.toJSONSchema()` output, and builds `ActionSchemaMetadata` per `appId` (or caches by `${appId}\0${action.id}`), preventing cross-app `defaultWith`/`presets` leakage.
  - **Deterministic Precedence:** Global `DomainPack`s (`appId` omitted) apply at lower precedence than `appId`-scoped `DomainPack`s (`domainPack.appId === appId`), merged in config order.
- **TestRunner (`src/runner/test-runner.ts`):**
  - Generates `runId = crypto.randomUUID()` (or inherits suite `runId`).
  - Merges `registry.getDefaultWith(appId, step.action)` beneath resolved `step.with` (`{ ...defaultWith, ...resolvedInput }`) **before** Zod validation and security guards (`assertAllowedTargetUrl`, `redactSecrets`), so all security invariants still apply to defaulted values.
  - Passes `ctx.logger.child({ runId, layer: action.capability === "domain" || action.scope !== "global" ? "plugin" : "core", capability, appId, workerId, sessionId, actionId, stepIndex })`.
- **Correlated `QakitLogger` & `RunEvent` (`src/logger.ts`, `src/runner/events.ts`, `src/runner/test-runner.ts`):**
  - `LoggerContext` adds `runId`, `layer?: "core" | "plugin" | "studio" | "mcp" | "cli"`, `capability?: CapabilityId`, `actionId`, `stepIndex`.
  - `emit()` formats tags `[LEVEL | run:<8chars> | layer | cap:<cap> | workerId | sid:<8chars> | appId]` and always applies `redactSecrets()`.
  - `RunEvent` and `StepResult` carry `runId?: string` and `capability?: CapabilityId`.
- **Cross-Engine `LocatorBuilder` (`src/adapters/locator-builder.ts`):**
  - Adds `accessibilityId`, `id`, `className`, `androidUiAutomator`, `iosPredicate` to `LocatorDescriptor.by` + `LocatorBuilder.byAccessibilityId()`, `byId()`, `byClassName()`, `byAndroidUiAutomator()`, `byIosPredicate()`.
  - `resolveAppiumLocator(input: LocatorInput): { using: string; value: string }` — rejects empty/whitespace inputs (`VALIDATION_ERROR`), handles plain strings (`~id` -> `accessibility id`, `//...` -> `xpath`), `testId` -> `accessibility id`, `text` -> XPath 1.0 `concat(...)` escaped literal (`exact: true` -> `//*[@text=<lit> or @label=<lit> or @name=<lit>]`, `exact: false` -> `//*[contains(@text,<lit>) or contains(@label,<lit>) or contains(@name,<lit>)]`), and rejects web-only strategies (`role`, `css`, `frame`) with an actionable hint.

## 2. Plugin & Studio Integration
- `perfPlugin()`, `securityPlugin()`, `mobilePlugin()` wrap existing `create*Actions()` with `capability`, `label`, `riskLevel`, and `presets`.
- `@qakit/mobile` accepts `selector?: LocatorInput` OR legacy `{ using?, value? }` (no `.default("accessibility id")` on `using` so Zod doesn't collide; fallback `"accessibility id"` applied only when `value` is given without `selector`, enforced via `.refine()`), using `resolveAppiumLocator(input.selector)` when `selector` is provided.
- Studio (`ui/markup.ts`, `ui/client.ts`) preserves all existing IDs (`#global-browser`, `#btn-run-opts`, `#dialog-backdrop`, `#loc-by`, `#loc-val`, `#loc-name`, `#loc-frame`) while adding `#tc-cap-pills`, `[data-preset-step]`, and `#loc-engine`.

## 3. Independent SA Subagent Cross-Review
- **Reviewer:** Independent `research` subagent (`SA Architecture Reviewer`, conversation `3ff8ab20-b817-4ca6-9122-17c8b6235877`)
- **Round 1 Verdict:** `CHANGES_REQUESTED` — caught `ActionRegistry.schemaCache` cross-app poisoning, `DomainPack` precedence & security ordering, missing `QakitLogger`/`RunEvent` contract details, XPath `exact` vs `contains` escaping, and `@qakit/mobile` Zod `.default()` trap.
- **Resolution:** All 5 findings integrated into Sections 1–2 above. **SA Gate Resolved → Proceeding to DEV.**
