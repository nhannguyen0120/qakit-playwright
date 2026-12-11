# Stage 03 — PO Product Brief & MoSCoW Scope (`qakit-unified-abstraction`)

- **Value Proposition:** **Pick any Web UI, API, DB, Mobile, Performance, or Security action visually in Studio, customize defaults and presets per domain with `defineDomainPack()`, target elements across Playwright and Appium 2 with one `LocatorBuilder`, and trace every step via a single `runId`-correlated log stream.**
- **Must Have:**
  - `CapabilityId`, `QakitPlugin`, `defineDomainPack()`, `AppTargetConfig.capabilities`
  - Unified `LocatorBuilder` + `resolveAppiumLocator()` + Studio Web/Mobile Locator Builder
  - Correlated `QakitLogger` (`runId`, `layer`, `capability`) + `RunEvent` + Studio Report badges
  - Studio Capability Filter Pills + 1-Click Step Preset Picker + Config Capabilities Matrix
  - `examples/multi-app-demo` demonstrating `plugins` + `defineDomainPack`
- **Out of Scope:** Hosted SaaS multi-tenant state; breaking existing `create*Actions()` or `{ using, value }` mobile locators.
