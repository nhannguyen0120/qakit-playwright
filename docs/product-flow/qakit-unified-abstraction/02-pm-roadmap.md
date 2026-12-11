# Stage 02 — PM Release Plan & Risk Register (`qakit-unified-abstraction`)

## Vertical Slices
1. **M1 — Core Unified Abstraction (`@qakit/core`):** `CapabilityId`, `QakitPlugin`, `DomainPack` / `defineDomainPack()`, `AppTargetConfig.capabilities`, `ActionRegistry` capability/defaultWith/preset resolution, unified `LocatorBuilder` (`resolveAppiumLocator`), correlated `QakitLogger` (`runId`, `layer`, `capability`), and `RunEvent` capability/runId tags.
2. **M2 — Plugin Upgrades (`@qakit/perf`, `@qakit/security`, `@qakit/mobile`):** Export `perfPlugin()`, `securityPlugin()`, `mobilePlugin()` with rich `label`, `capability`, `riskLevel`, `presets`; upgrade `@qakit/mobile` to accept unified `LocatorInput` (preserving `{ using, value }` backward compatibility); emit correlated `ctx.logger` logs.
3. **M3 — Studio, MCP & Multi-App Demo:** Studio Test Case Builder **Capability Filter Pills** + **1-Click Preset Picker**, unified **Web ↔ Mobile Visual Locator Builder (`#loc-backdrop`)**, Config **Capabilities & Domain Packs** panel, Report **Capability Badges & `runId`**, and `examples/multi-app-demo` Domain Pack demo.
4. **M4 — Independent Gate Reviews:** SA, DEV (`code-review-and-quality` + `performance-optimization`), QA (`web-design-guidelines` + RTM), and Security Audit.
