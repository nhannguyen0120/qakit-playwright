# Stage 05 — Business Analyst Requirements Specification (`qakit-unified-abstraction`)

## Functional Requirements & Gherkin Acceptance Criteria

### FR-01 — Unified Capability, `QakitPlugin` & `defineDomainPack()`
- **AC-01.1:** `ActionDefinition` and `ActionSchemaMetadata` support optional `capability`, `label`, `riskLevel`, and `presets`; when omitted, `capability` is inferred from ID prefix (`ui.`, `api.`, `db.`, `mobile.`, `perf.`, `security.`, else `domain`).
- **AC-01.2:** `QakitConfig` supports `plugins?: QakitPlugin[]` and `domainPacks?: DomainPack[]`, and `AppTargetConfig` supports `capabilities?: CapabilityId[]`. `ActionRegistry.getForApp(appId)` filters out actions whose capability is excluded by `app.capabilities`.
- **AC-01.3:** `defineDomainPack()` supports `defaultWith` (merged as defaults under step `with` at runtime in `TestRunner` AND exposed in `ActionSchemaMetadata.defaultWith` for Studio) and `presets` (merged into `ActionSchemaMetadata.presets` for Studio Preset Picker).

### FR-02 — Unified Cross-Engine `LocatorBuilder` (Playwright + Appium 2)
- **AC-02.1:** `LocatorDescriptorSchema` & `LocatorBuilder` support mobile strategies (`accessibilityId`, `id`, `className`, `androidUiAutomator`, `iosPredicate`) alongside existing Playwright strategies (`role`, `text`, `label`, `placeholder`, `altText`, `title`, `testId`, `css`, `xpath`, `locator`).
- **AC-02.2:** `resolveAppiumLocator(input)` in `@qakit/core` maps `LocatorInput` (string or `LocatorDescriptor`) cleanly to Appium W3C `{ using, value }` (including `testId` -> `accessibility id`, `accessibilityId` -> `accessibility id`, `androidUiAutomator` -> `-android uiautomator`, `iosPredicate` -> `-ios predicate string`, `className` -> `class name`, `text` -> `xpath` exact/contains).
- **AC-02.3:** `@qakit/mobile` actions (`mobile.tap`, `mobile.fill`, `mobile.assertText`, `mobile.assertVisible`) accept `selector: LocatorInput` while keeping backward compatibility with `{ using, value }`.

### FR-03 — Correlated System-Wide Logging (`QakitLogger`, `RunEvent`, Studio, MCP)
- **AC-03.1:** `LoggerContext` includes `runId`, `layer` (`core | plugin | studio | mcp | cli`), `capability`, `appId`, `workerId`, `sessionId`, `actionId`, `stepIndex`; formatted log lines include `run:<shortId>`, `layer`, and `cap:<capability>` tags with `redactSecrets()` always enforced.
- **AC-03.2:** `TestRunner` / `SuiteRunner` generate a `runId` per run, pass `ctx.logger.child({ runId, layer: "core", capability, appId, workerId, actionId, stepIndex })` into every step, and attach `runId` + `capability` to `RunEvent` (`step:start`, `step:end`, `test:start`, `test:end`, `suite:start`, `suite:end`) and `StepResult`.
- **AC-03.3:** `@qakit/mcp` logs tool calls via `QakitLogger` (`layer: "mcp"`, `stderr` only) so `stdout` JSON-RPC stays clean.

### FR-04 — Studio Point-and-Pick UI & Multi-App Demo Showcase
- **AC-04.1:** Studio Test Case Builder renders `#tc-cap-pills` capability filters, friendly action labels, 1-click `[data-preset-step]` Preset Picker, and unified Web/Mobile `#loc-backdrop` Locator Builder (`#loc-engine`).
- **AC-04.2:** Studio Config tab displays App Capabilities & Domain Packs matrix; Reports & Live SSE display capability chips & `runId`; `examples/multi-app-demo` uses `plugins` + `defineDomainPack` and passes `demo` E2E.
