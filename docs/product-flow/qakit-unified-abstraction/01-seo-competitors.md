# Stage 01 — Competitor Benchmark & Unified Abstraction Strategy (`qakit-unified-abstraction`)

> **Goal:** Abstract all integrated capabilities (Web UI, API, DB, Mobile App, Performance, Security, Domain Actions), unify Cross-Engine `LocatorBuilder` (Playwright + Appium 2 + Studio UI), and unify correlated structured logging (`runId`, `layer`, `capability`) across the entire system.

## Competitor Comparison (Unified Authoring & Customization)
- **Katalon Studio:** Has GUI action picking & Object Repository, but locks users into proprietary Groovy formats and paid KRE CI licenses.
- **Playwright + Appium + k6 + Nuclei separately:** Powerful individually, but teams must learn 4 locator syntaxes, 4 config formats, and 4 disconnected log streams.
- **`qakit` Unified Abstraction:** One `ActionRegistry` with `capability` + `presets` + `defineDomainPack()`, one cross-engine `LocatorBuilder` + Studio Visual Locator Picker (`Web ↔ Mobile`), and one `runId`-correlated `QakitLogger` + Studio Report capability badges.
