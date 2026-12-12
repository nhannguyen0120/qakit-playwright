# QAKit Regression & User-Perspective UX Gap Audit

## 1. Regression Verification Summary
- **`pnpm.cmd test`:** PASS across all 14 workspace projects (`core`: 42 tests / 10 files, `studio`: 3 files, `cli`: 2 tests, `mcp`: 1 test, `mobile`: 1 test, `perf`: 1 test, `security`: 1 test, `db-*`: 6 adapters).
- **`pnpm.cmd --filter @qakit-pw/example-multi-app-demo demo`:** PASS (2 passed, 0 failed, 896ms).

---

## 2. User-Perspective UX & Feature Gaps (Compared to Popular QA Tools)

### P0 — Critical Authoring Bugs & Blocking Workflows

1. **Schema-Blind Single-Line Inputs & Type Coercion Corruption (`packages/studio/src/ui/client.ts:631-642, 1081-1097`)**
   - `ActionRegistry.listSchemasForApp` exports full JSON Schema (`enum`, `type`, `description`, `default`, `additionalProperties`), but `renderStepCards` renders every parameter as a plain 1-line `<input>`.
   - `[data-param]` `oninput` blindly runs `JSON.parse` on numeric/boolean-looking strings (`"00123"`, `"12345"`, `"true"`) without checking `props[key]?.type`, corrupting `z.string()` values and silently ignoring invalid JSON mid-typing while keeping the green `valid` badge (`client.ts:584-588, 618`).

2. **API Testing UX Unusable vs. Postman / Bruno / Hoppscotch (`packages/core/src/actions/builtins-api.ts:18-41`, `client.ts:631-642, 2180`)**
   - `method` is a free-text `<input>` instead of a `<select>` (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`).
   - `headers`, `params` (query), `form`, and `multipart` are single-line raw strings instead of **Key-Value tables** (with enable/disable checkboxes and URL `?query` sync).
   - **No Path Parameter editor** for `:id` / `{id}` templates in `url` (e.g. `/api/orders/{id}`).
   - `body` is a 1-line `<input>` with no multi-line JSON editor, Body Mode switcher (`none | json | form | multipart | raw`), or Auth helper (`Bearer` / `Basic` / `API Key`).
   - No ad-hoc **"Send / Test Step"** button, no **cURL import**, and no structured response viewer (status pill, headers table, click-to-copy JSONPath / generate `api.assertJsonPath`).

3. **Token Picker (`{$}`) Overwrites Field & Misses Nested Paths (`packages/studio/src/ui/client.ts:1211-1249`)**
   - Clicking a token executes `targetList[stepIdx].with[paramKey] = tok;` (`client.ts:1237`), wiping existing text (breaks `/users/$vars.id`, `Bearer $env.TOKEN`, SQL `WHERE id = $data.id`).
   - Misses `$vars.<saveAs>.body.*` / `.text` / `.value`, `$row.<field>` for `forEach`, and `$data` array paths (`server.ts:97-108` skips arrays).
   - Missing `{$}` picker in Locator Modal, `forEach`, SQL editor, and Raw YAML.

4. **No Live Step-by-Step Debugging, Pause, or Run Cancellation vs. Playwright UI Mode / Cypress (`client.ts:337-429`, `server.ts:1240-1352`, `cli/src/index.ts:80-261`)**
   - Studio streams text-only `step:end` logs without live per-step DOM/screenshot preview, `step:start` indicator, step pause/breakpoint, "Run step" / "Run up to step", or **Cancel Run** button (`req.on('close')` unhandled in `/api/run/stream`).
   - `runTarget` forces switching away from `testcase` tab to `report` tab, breaking rapid edit-and-retest loops.
   - CLI `run` lacks `--watch`, `--ui`/`--debug`, folder execution (`qakit run tests/smoke`), and `--case <index>`, while CLI `validate` does not validate `with` payloads against action Zod schemas.

5. **Unsaved Edit Data Loss & Silent State Mutations (`client.ts:290, 556, 901, 1195, 1397, 2361, 2464`)**
   - `state.tcDirty` is never guarded on tab switch, file switch, `Ctrl+K`, Global App switch, or `beforeunload`. `suiteObj`, `dataContent`, and `envEntries` lack dirty tracking.
   - `saveTestCase` (`client.ts:1195`) silently overwrites `state.tcAsset.app = state.selectedApp`.
   - `saveSuite` (`client.ts:1397`) silently ignores unchecking all tests (`if (checked.length > 0)`), and Suite Builder lacks `excludeTags` / `suite.setup` controls.

6. **Locator Builder Data Loss & Web/Mobile Strategy Mixing (`client.ts:1252-1269, 2386-2415`, `markup.ts:165-203`)**
   - Opening a locator that has `exact`, `nth`, `hasText`, `hasNotText`, `has`, `chain`, or `frame[]` and clicking `Apply Locator` overwrites and strips those fields.
   - Missing `altText`, `title`, and `locator` in `#loc-by`, while mobile-only strategies (`androidUiAutomator`, `iosPredicate`, `accessibilityId`) remain selectable when `engine === 'web'`.
   - No live Playwright element picker / match-count verification.

---

### P1 — High-Impact UX Friction & Tool Parity Gaps

7. **Mobile / Perf / Security Plugin UX vs. Appium Inspector / k6 / OWASP ZAP (`client.ts:2161-2170`, `packages/perf/src/index.ts`, `packages/mobile`, `packages/security`)**
   - Complex fields (`perf.k6Load.stages`, `headers`, `jsonBody`, `mobile.startSession.capabilities`) render as 1-line text inputs.
   - **Mobile:** No device screenshot + XML hierarchy inspector or Appium server connectivity check.
   - **Perf:** Report only shows flat metric chips; no p50/p95/p99 latency breakdown, RPS, or SLA threshold pass/fail badges.
   - **Security:** Report shows a 4-column table with no severity filter/summary, remediation drawer, or baseline diff.

8. **Database Explorer vs. DBeaver (`client.ts:1644-1716`, `server.ts:745, 818`)**
   - No **"Insert as `db.assertRow` / `db.assertCount` step"** button from query results.
   - Clicking a table immediately runs `SELECT * LIMIT 50`; `NULL` renders identically to empty string `""`; MongoDB/schemaless columns drop fields not present on row 0 (`server.ts:818`); `configured: false` shows `"No tables"` instead of `qakit.config.ts` setup guidance.
   - `#db-sql-input` lacks `Ctrl+Enter`, autocomplete, query history, and CSV/JSON export.

9. **Environment Switcher & Recorder Ergonomics (`client.ts:1865-1976, 2464-2474`)**
   - `#global-env` `onchange` does not call `render()` or show the active environment's resolved `baseUrl` in the topbar.
   - Recording tab runs full `render()` every 1.5s (wiping `#rec-url` focus and scroll), overwrites existing files without confirmation, cannot append steps to the open test case, and hardcodes `data/<name>.data.ts`.

10. **Report Comparison & Large-Suite Triage (`client.ts:2001-2331, 2158`)**
    - No run-to-run regression diff, no case search / "Failed only" filter, and no Collapse/Expand All steps toggle.
    - Step screenshot preview (`client.ts:2158`) still uses `.replace(state.meta.workspaceRoot, '')` instead of `toRelativeArtifactPath()`, risking Windows drive-case failure.

11. **YAML Builder Missing Step Controls & Insert-at-Index (`client.ts:628-643, 837-846, 1042`)**
    - Step cards omit `timeoutMs`, `retry`, `retryDelayMs`, `continueOnError`; multi-case assets omit asset-level `beforeSteps`/`afterSteps` and case-level `app`/`data`/`tags` editors; actions always append to the end (no insert-between-steps).

---

### P2 — Ergonomics, Navigation & Onboarding Polish

12. **Keyboard Shortcuts & Modal Navigation (`client.ts:2346-2379, 2438-2455`)**
    - No `ArrowUp`/`ArrowDown`/`Enter` in `Ctrl+K`, Token Modal, or Action Suggest; `Ctrl+S` does not save `data`/`.env`; no `Ctrl+Enter` / `F5` run shortcut.
13. **Explorer Search, File Quick-Run & Empty States (`client.ts:649-684, 1300, 1464, 2230`)**
    - No search/tag filter in Explorer tree; no inline `▶ Run` on individual YAML files; bare muted `<p>` empty states in Suite/Data/Reports.
14. **DOM Scroll Reset & Raw Editor (`client.ts:814, 942-1169, 1486, 2333-2343`)**
    - Every small reorder/filter click rebuilds `#view-root` and resets scroll/focus; raw YAML/Data textareas lack line numbers and Tab indentation.
15. **CLI Onboarding & Utility Commands (`packages/cli/src/index.ts:388-490`)**
    - Missing `qakit report`, `qakit show-trace`, `qakit record`, and `--with perf,security,mobile` sample test scaffolding.
