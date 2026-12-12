# QAKit Full P0/P1/P2 UX & Parity Overhaul Result

## Implemented Across P0, P1, and P2

### Core & CLI (`packages/core`, `packages/cli`)
- **`api.request` (`packages/core/src/actions/builtins-api.ts`):** Added `pathParams` (`:id` & `{id}` URL-encoded substitution) and `auth` (`none` | `bearer` | `basic` | `apikey`) header injection via Playwright `APIRequestContext`.
- **Cancellation (`packages/core/src/runner/test-runner.ts`):** Added `signal?: AbortSignal` to `RunTestOptions`; aborts cleanly before non-teardown steps while guaranteeing `afterSteps`, `stopTracing()`, and browser/DB disposal still execute.
- **CLI Parity (`packages/cli/src/index.ts`):**
  - `qakit run`: added directory target (`runTestFolder`), `--case <index>`, `--debug` (`PWDEBUG=1` + headed), and `--watch`.
  - `qakit validate`: validates `step.with` (merged with `getDefaultWith`) against action Zod schemas when no template token is present and verifies referenced `$data.*` paths exist, with actionable `Hint:` messages.
  - `qakit init`: scaffolds sample YAML tests when `--with perf,security,mobile` is passed.
  - Added `qakit show-trace <zipPath>` and `qakit report [resultsDir]` commands.

### Studio Server & UI (`packages/studio`)
- **Server (`packages/studio/src/server.ts`):**
  - `POST /api/api-send`: ad-hoc Playwright-native HTTP request execution with `$env.*` resolution, `pathParams`, and `auth`.
  - `POST /api/run/cancel` + SSE `run-meta` + `res.on("close")` disconnect abort.
  - `/api/db/query`: union of column keys across all capped rows (supports heterogeneous MongoDB documents).
  - `flattenKeys`: extracts `$row.<field>` and nested array keys for Token Picker.
  - `POST /api/reports/allure`: cross-platform `npx-cli.js --yes allure awesome` fallback when `allure` is not installed locally.
- **Schema-Driven Builder & API UX (`packages/studio/src/ui/client.ts`, `markup.ts`, `styles.ts`):**
  - Renders `enum` dropdowns, `boolean` selects, `number` inputs, Key-Value tables (`headers`, `params`, `pathParams`, `form`, `multipart` + URL `:id`/`{id}` sync), `auth` helper, multi-line JSON `body` editor with `Format JSON` & inline syntax errors, and stops coercing string fields (`"00123"`, `"true"`).
  - Added **Import cURL** modal (`#curl-backdrop`), **Send ▶** ad-hoc API testing with status/duration/headers/JSON preview, and 1-click `+ Assert Status` / `+ Assert JSONPath`.
  - Added step-level execution options (`timeoutMs`, `retry`, `retryDelayMs`, `continueOnError`), `+ Below` insert-at-index, and collapsible optional fields.
- **Token Picker, Locator Builder, Safety, DB, Recorder, Reports & P2:**
  - `{$}` Token Picker inserts/appends instead of overwriting, includes `$vars.<saveAs>.*` & `$row.*`, and works in Locator Modal, `forEach`, SQL editor, and Raw YAML.
  - Locator Modal filters Web vs. Mobile strategies, adds `altText`/`title`/`locator` + ARIA role datalist, and preserves `exact`, `nth`, `hasText`, `hasNotText`, `frame[]`, and advanced fields.
  - Unsaved-change guards across `tcDirty`, `suiteDirty`, `dataDirty`, `envDirty`, and `beforeunload`; `saveTestCase` preserves `tcAsset.app`; `saveSuite` allows empty `tests: []` and adds `setup` + `excludeTags`.
  - Live Execution Drawer on `testcase` tab with inline step status + `Cancel Run`; topbar `#env-base-pill`; DB onboarding card, schema preview with `Query Top 50 ▶`, `NULL` badges, `+ Assert` (`db.assertRow` / `db.assertCount`), `Ctrl+Enter`, history, and CSV/JSON export.
  - Recorder polls in-place without losing `#rec-url` focus, supports step reorder/delete, `Append to Open Test`, and overwrite confirmation.
  - Reports fix Windows `screenshotPath` (`toRelativeArtifactPath`) & legacy `[REDACTED]` history self-healing, and add case search, `Failed only`, `Expand/Collapse All`, Run-to-Run Comparison, Security severity filter + remediation, and `Copy Output JSON`.
  - Keyboard navigation (`↑`/`↓`/`Enter`) in `Ctrl+K`, Token Modal, Action Suggest; `Ctrl+S` on all editors; `Ctrl+Enter` to Run; Explorer filter + file-level `▶` Run; Raw YAML line-number gutter + `Tab` indent; scroll preservation.

## Final Verification
- `pnpm.cmd lint`: PASS (86 files, 0 errors, 0 warnings)
- `pnpm.cmd build`: PASS (13 packages)
- `pnpm.cmd audit --audit-level=moderate`: PASS (`No known vulnerabilities found`)
- `pnpm.cmd --filter @qakit-pw/example-multi-app-demo demo`: PASS (2 passed, 0 failed)
- `pnpm.cmd test`: PASS across all 14 workspace projects
