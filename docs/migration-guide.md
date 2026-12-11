# Migration Guide — Moving to `qakit`

## From Katalon Studio
| Katalon Concept | `qakit` Equivalent |
| :--- | :--- |
| Object Repository | Inline Playwright-native locators (`role`, `label`, `testId`, `text`, `css`) + Smart Locator Builder in Studio |
| Custom Keywords (Groovy) | Typed App-scoped Actions (`actions/<app>.actions.ts`) using TypeScript + Zod (`qakit add-action`) |
| Test Data (Excel/CSV) | Git-native `.data.ts` modules bound to `$data.*` + `forEach` data-driven loops |
| Test Suites & Collections | `suites/*.suite.json` with `workers`, `retries`, `tags`, and `setup` (`storageState`) |
| Katalon Runtime Engine (Paid CI) | `qakit run` on any CI runner at **$0 license cost** |

**Recommended Pilot Path:** Do not migrate all tests at once. Pick **1 high-value checkout/login regression flow**, model it in `qakit`, wire it into GitHub Actions, and expand once your team validates maintenance speed.

## From Robot Framework (+ Browser Library)
- Eliminate the **Python + Node.js dual-stack** in CI: `qakit` runs on Node.js 22+ only.
- Replace Pabot external parallel orchestration with built-in `--workers <n>` and `--shard <i/n>`.
- Map `.robot` resource keywords to typed `defineAction()` TypeScript actions with automatic Zod validation and Studio autocomplete.

## From Raw Playwright (`.spec.ts`)
- Keep using native Playwright locators, `expect()`, `APIRequestContext`, and Playwright Trace Viewer — `qakit` wraps Playwright directly without replacing it.
- Move repetitive end-to-end business flows into declarative multi-case YAML so manual QA teammates can author and maintain cases in Studio while SDETs own reusable App Actions.
