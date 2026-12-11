# Stage 04 — UI/UX Design Spec (`qakit-unified-abstraction`)

## 1. Test Case Builder — Capability Filter Pills & Preset Picker
- **Capability Filter Strip (`#tc-cap-pills`):** Compact horizontal pill row above the action search box:
  `All` | `Web UI` | `API` | `DB` | `Mobile` | `Perf` | `Security` | `Domain`
  - Only capabilities with >= 1 action for the active `selectedApp` (and allowed by `app.capabilities`) are highlighted; clicking a pill filters the action suggest dropdown immediately.
  - Each item in `#action-suggest-list` displays friendly `label` (or `id`), `id` in mono, capability chip, and `active` warning chip when `riskLevel === "active"`.
- **1-Click Preset Picker on Step Card:**
  - When an action defines `presets` (either from plugin or `defineDomainPack`), the Step Card header renders a compact `<select data-preset-phase="..." data-preset-step="...">` (`Apply preset...`) that fills `step.with` with a deep clone of the preset and refreshes the live validation pill.

## 2. Unified Web & Mobile Visual Locator Builder (`#loc-backdrop`)
- Adds an **Engine Mode Toggle** (`Web (Playwright)` | `Mobile (Appium 2)`) inside `#loc-backdrop`.
- **Web strategies:** `role`, `label`, `placeholder`, `testId`, `text`, `css`, `xpath` (+ `name`, `frame`).
- **Mobile strategies:** `accessibilityId`, `testId`, `id`, `text`, `xpath`, `className`, `androidUiAutomator`, `iosPredicate`.
- Clicking `⌖` on any `mobile.*` step automatically opens `#loc-backdrop` in `Mobile (Appium 2)` mode; clicking `⌖` on any `ui.*` step opens in `Web (Playwright)` mode.

## 3. Config & Reports Integration
- **Config & MCP Tab:** Shows a clean **App Capabilities & Domain Packs** table listing each app's enabled capabilities + installed plugin runtimes (`k6`, `nuclei`, `appium`).
- **Reports & Live SSE:** Displays `[UI]`, `[API]`, `[DB]`, `[MOBILE]`, `[PERF]`, `[SEC]`, `[DOMAIN]` capability chips + `runId` badge on each run card and live log line.
