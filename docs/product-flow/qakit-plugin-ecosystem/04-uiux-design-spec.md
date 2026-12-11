# Stage 04 — UI/UX Design Spec (`qakit-plugin-ecosystem`)

> **Surface Mode:** `Operate` (Studio Config & Dashboard Health) + `Read` (`docs/plugins.md`)

## 1. Studio Integration (Zero Clutter)
- **Dashboard Health Strip:** Remains clean & compact — does NOT spam warnings when optional plugins (`k6`, `nuclei`, `appium`) are not installed (only shows optional plugin chips in **Config & MCP** tab under a compact `"Optional Plugin Runtimes"` card: `k6`, `nuclei`, `appium` as `Available` green chip or `Not Installed (optional)` muted chip).
- **Test Case Action Picker:** Because `@qakit/perf`, `@qakit/security`, and `@qakit/mobile` register standard Zod-typed `defineAction()` actions into `ActionRegistry`, they automatically appear in Studio's Action Suggest Picker, Visual Builder form fields, and MCP `list_actions` with zero custom frontend hardcoding!

## 2. Docs Craft (`docs/plugins.md`)
- Answer-first guide with clear plugin matrix, exact `qakit.config.ts` registration snippet, runnable YAML examples for `perf.k6Load`, `perf.webVitals`, `security.auditHeaders`, `security.nucleiScan`, `mobile.tap`/`mobile.fill`, and explicit Safety Guardrail documentation (`unslop`-clean, zero emoji icons).
