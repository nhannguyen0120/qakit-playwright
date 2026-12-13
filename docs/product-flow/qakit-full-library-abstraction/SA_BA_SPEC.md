# qakit — Full-Library Abstraction: SA/BA Spec (v0.3.0 plan)

> [!IMPORTANT]
> Docs only, no code yet. Decisions you made (via `/grill-me`):
> 1. **Hybrid abstraction**: typed actions for common features + one allowlisted, schema-validated **advanced** action per pillar.
> 2. **Shared base option schemas** in `core`, reused by every pillar/plugin.
> 3. **Safety defaults stay**: DB read-only, Nuclei blocks destructive tags, k6 caps, mobile execute allowlist. Users can raise limits in `qakit.config.ts` for **Nuclei, k6, Mobile**. For DB, only `maxRows` can be raised.
> 4. Rollout in 3 waves after you approve this doc.

---

## 1. Audit Results — Studio CRUD & Run (as a tester)

Most flows work end-to-end: YAML create/open/save/delete, Visual↔Raw, step add/del/dup/reorder, multi-case, before/afterSteps, step `disabled`, `forEach`, suite add/remove tests + setup/teardown, run file / single case / folder / suite (tags, shard), report history, HTML/JSON/JUnit export, trace viewer.

**Confirmed bugs (9):**

| ID | Flow | Problem | Evidence | Fix |
|---|---|---|---|---|
| BUG-01 | Case `skip` | No toggle in Visual Builder. Runner still opens the browser, runs `afterSteps`, and reports `passed` | `client.ts:1267-1277`, `test-runner.ts:189,276,592` | Add a skip toggle; runner returns `status: "skipped"` with no browser and no steps |
| BUG-02 | Data dropdown | Inserts a workspace-relative path, but the loader resolves it relative to the YAML file (ENOENT in subfolders) | `client.ts:1614`, `data/loader.ts:15-18` | Convert with `computeRelativePath(tcPath, value)` |
| BUG-03 | Rename/Move | Suite `teardown` is not rewritten; moving a folder doesn't update the open editor path | `asset-manager.ts:307`, `client.ts:1117-1184` | Rewrite `teardown`; update `state.*Path` prefix |
| BUG-04 | Create suite | Fails when the workspace has 0 YAML files (`tests.min(1)`) | `client.ts:2306`, `schemas.ts:82` | Require picking ≥1 test, or show an empty-state CTA |
| BUG-05 | Suite tags | No editor for persisted `suite.tags` (only runtime filter) | `client.ts:2290,2338` | Add a `tags` field bound to `suiteObj.tags` |
| BUG-06 | Cancel run | Cancel button exists only in the Test Case tab | `client.ts:1216`, `renderReportTab` | Add Cancel to the Report/Suite live banners |
| BUG-07 | Skipped step display | Shown as red **fail** in Reports and HTML export | `client.ts:3454`, `reporter.ts:322` | Neutral `skipped` badge |
| BUG-08 | Live step state | `phase:idx` key collides across cases/`forEach` rows; full `render()` per SSE event | `client.ts:467-518,917` | Key by `testName+phase+idx`; throttle renders |
| BUG-09 | New YAML | `createNewTc` does not warn about unsaved changes. Data files have no duplicate icon | `client.ts:1329,1057` | Call `confirmDiscardDirty()`; enable `⧉` for data |

---

## 2. Coverage Matrix — current vs library

| Pillar | Library | Actions now | Biggest gaps (P0) |
|---|---|---|---|
| **UI** | Playwright Page/Locator | 54 | click `modifiers/position/clickCount/delay/trial`; `selectOption` by label/index; `mockRoute` abort/continue; `setChecked`; asserts `Class/CSS/Focused/InViewport`; `ui.count` |
| **API** | APIRequestContext | 5 | multipart **file** upload; `OPTIONS`, `failOnStatusCode`, `ignoreHTTPSErrors`, client certs; real JSONPath `api.extract` |
| **DB** | pg, mysql2, mssql, oracledb, mongodb, node:sqlite | 5 | `listTables`/`describeTable` (adapters already support them, no action); per-query `timeoutMs`/`maxRows`; named params; `db.waitForRow` |
| **Mobile** | Appium 2 W3C / UiAutomator2 / XCUITest | 27 | `-ios class chain`/`-image` locators; assert `enabled/selected/checked/attribute/count`; install/remove/background/deep link; cloud hub auth (BrowserStack/Sauce) |
| **Perf** | k6, Lighthouse, Playwright CDP | 3 | k6 scenarios/RPS/checks/thresholds/multi-endpoint; Lighthouse categories/throttling/extraHeaders/HTML report artifact; TBT, resource budgets, network/CPU throttling |
| **Security** | Nuclei + passive checks | 6 | Nuclei auth headers/templates/exclude IDs/rate limit/SARIF; `auditTls`, `auditMixedContent`, `auditRedirect`; per-action `ignoreRuleIds`/`failOnSeverity` |

Full P1/P2 lists are in the backlog (§6).

---

## 3. BA — Requirements

### 3.1 Glossary
- **Typed action**: an action with a full Zod schema. Studio renders it as a form.
- **Advanced action**: one per pillar. Calls a library method or command from an **allowlist** with schema-validated `args` (`ui.locator`, `api.raw` *(not needed, `api.request` covers it)*, `db.mongoQuery`, `mobile.execute`, `perf.k6Load.scenarios`, `security.nucleiScan.templates`).
- **Base option schema**: a reusable Zod fragment shared across actions (e.g. `TimeoutRetry`, `ClickOptions`).
- **Safety limit**: a hard cap enforced by the plugin. Defaults are safe; only allowed limits can be raised in config.

### 3.2 Functional Requirements (grouped)

**FR-01 — Studio CRUD/Run correctness:** BUG-01…BUG-09 fixed.
- *AC-01.1:* Given a case with `skip: true`, When run, Then no browser is launched, the case status is `skipped`, and the report shows a neutral badge.
- *AC-01.2:* Given `tests/sub/a.yaml` and the user picks `data/x.data.ts`, Then YAML stores `../../data/x.data.ts` and the run loads it.
- *AC-01.3:* Given a suite run started from the Suites tab, When the user clicks Cancel in the Report tab, Then the run aborts and is marked `cancelled`.

**FR-02 — Base option schemas** (core `actions/options/*.ts`):
`TimeoutRetry {timeoutMs, retry}`, `ClickOptions {button, modifiers[], position{x,y}, clickCount, delayMs, force, trial}`, `ScreenshotOptions {fullPage, mask[], clip, animations}`, `HttpRequestOptions {headers, params, pathParams, auth, timeoutMs, ignoreHTTPSErrors, failOnStatusCode, maxRedirects}`, `DbQueryOptions {params | namedParams, timeoutMs, maxRows}`, `SecurityBase {headers, ignoreRuleIds, failOnSeverity, attachSarif}`, `MobileTarget {selector | using+value, sessionId, timeoutMs}`, `ArtifactOptions {attach: boolean, formats[]}`.
- *AC-02.1:* Every action using a base schema shows identical field names, labels and defaults in Studio forms and MCP tool schemas.

**FR-03 — Typed P0 actions per pillar** (see backlog W1).
- *AC-03.1:* Each new or extended action has Zod schema, `label`, `description`, `presets` (if useful), and a unit test with an injectable runner/mock.

**FR-04 — Advanced actions (allowlisted):**
| Action | Allowlist | Args |
|---|---|---|
| `ui.locator` | Locator methods: `setChecked, count, allInnerTexts, allTextContents, boundingBox, isVisible, isEnabled, isChecked, inputValue` + expects `toHaveClass, toHaveCSS, toBeFocused, toBeInViewport, toMatchAriaSnapshot, toHaveAccessibleName` | `selector`, `method` (enum), `args` (per-method Zod), `saveAs` |
| `db.mongoQuery` | `find, aggregate, countDocuments, distinct` (read-only stages only; `$out`/`$merge` blocked) | `collection, filter, projection, sort, skip, limit, collation, hint, pipeline` |
| `mobile.execute` | `mobile: deepLink, scroll, swipeGesture, dragGesture, pinchOpenGesture, pinchCloseGesture, longClickGesture, pressButton, changePermissions, deviceInfo, getPerformanceData, activateApp, terminateApp, queryAppState` + config-extended | `script` (enum), `args` (per-script Zod) |
| `perf.k6Load` (extended) | executors: `constant-vus, ramping-vus, constant-arrival-rate, ramping-arrival-rate` | `scenarios`, `requests[]`, `checks[]`, `thresholds` |
| `security.nucleiScan` (extended) | template IDs/tags (destructive blocked unless config allows) | `templates[], excludeIds[], headers, rateLimit, concurrency, attachSarif` |

- *AC-04.1:* Given `ui.locator` with `method: "evaluate"`, Then validation fails with `file + step + hint: "method not allowlisted"`.
- *AC-04.2:* Given `db.mongoQuery` with a `$merge` stage, Then it is rejected before the driver is called.

**FR-05 — Configurable safety limits** (`qakit.config.ts`):
```ts
export default defineConfig({
  limits: {
    db:       { maxRows: 1000 },                               // DB stays read-only; only row cap is raisable
    perf:     { k6: { maxVus: 200, maxDurationSec: 600, maxRps: 500 } },
    security: { nuclei: { maxRateLimit: 100, allowTags: ["fuzz"] } },
    mobile:   { executeAllowlist: ["mobile: shell"] },          // extends default allowlist
  },
});
```
- *AC-05.1:* Given no `limits`, Then current safe defaults apply.
- *AC-05.2:* Given `limits.security.nuclei.allowTags: ["dos"]`, Then config load fails, because `dos`/`rce`/`sqli`/`takeover`/`exploit` are never unlockable.
- *AC-05.3:* Given an MCP (AI agent) session, Then raised limits **do not apply** unless `limits.allowForMcp: true`.
- *AC-05.4:* Studio Config tab shows the effective limits (default vs overridden).

**FR-06 — Studio form generation for advanced actions:** method/script dropdown → dynamic `args` form from per-method schema; artifacts (Lighthouse HTML, k6 summary, Nuclei SARIF, mobile recording) are attached to the report.

### 3.3 NFR
- **Security:** read-only DB guard unchanged; secrets in `headers`/`auth` redacted in logs, reports and MCP; no `evaluate`/arbitrary script anywhere; hub credentials only via `$env.*`.
- **Compatibility:** all existing YAML stays valid (new fields optional, defaults equal current behavior).
- **Performance:** Studio action list ≤ 300 ms; SSE renders throttled to ≤ 10/s.
- **DX:** every validation error includes file path, step index/name, and a fix hint (AGENTS.md).

### 3.4 Edge-Case Matrix
| Scenario | Trigger | Expected | Feedback |
|---|---|---|---|
| Unknown advanced method | `ui.locator method: foo` | Reject at validate | `Allowed: setChecked, count, …` |
| Limit above hard cap | `k6.maxVus: 100000` | Config load fails | `Hard cap 5000` |
| DB rows above cap | query returns 50k rows | Truncate at `maxRows`, flag `truncated: true` | warning chip |
| Mongo write stage | `$out` | Reject | `Read-only: $out/$merge blocked` |
| Plugin not installed | add `mobile.*` step | Insert allowed, run fails early | `pnpm add -D @qakit-pw/mobile` |
| Cloud hub creds missing | `serverUrl` w/o env | Fail at session start | `Set $env.BROWSERSTACK_KEY` |

---

## 4. SA — Architecture

```mermaid
flowchart TD
  subgraph core
    OPT["Base Option Schemas<br/>actions/options/*.ts"]
    REG["Action Registry"]
    LIM["Safety Limits Resolver<br/>(defaults + config + hard caps)"]
    UIA["ui.* typed + ui.locator"]
    APIA["api.* typed"]
    DBA["db.* typed + db.mongoQuery"]
  end
  subgraph plugins
    MOB["@qakit-pw/mobile<br/>typed + mobile.execute"]
    PERF["@qakit-pw/perf<br/>k6 scenarios / LH / CDP"]
    SEC["@qakit-pw/security<br/>passive + nuclei"]
  end
  CFG["qakit.config.ts limits"] --> LIM
  OPT --> UIA & APIA & DBA & MOB & PERF & SEC
  LIM --> DBA & MOB & PERF & SEC
  UIA & APIA & DBA & MOB & PERF & SEC --> REG
  REG -->|JSON Schema| STUDIO["Studio forms"]
  REG -->|JSON Schema| MCP["MCP tools"]
```

### 4.1 Contracts
```ts
// core/src/actions/options/index.ts
export const TimeoutRetry = z.object({ timeoutMs: z.number().int().positive().optional(), retry: z.number().int().min(0).max(5).optional() });
export const ClickOptions = z.object({ button: z.enum(["left","right","middle"]).optional(), modifiers: z.array(z.enum(["Alt","Control","Meta","Shift","ControlOrMeta"])).optional(), position: z.object({ x: z.number(), y: z.number() }).optional(), clickCount: z.number().int().min(1).max(3).optional(), delayMs: z.number().int().min(0).optional(), force: z.boolean().optional(), trial: z.boolean().optional() });
export const DbQueryOptions = z.object({ params: z.array(z.unknown()).optional(), namedParams: z.record(z.string(), z.unknown()).optional(), timeoutMs: z.number().int().positive().optional(), maxRows: z.number().int().positive().optional() });

// core/src/limits.ts
export interface QakitLimits {
  db?: { maxRows?: number };
  perf?: { k6?: { maxVus?: number; maxDurationSec?: number; maxRps?: number } };
  security?: { nuclei?: { maxRateLimit?: number; allowTags?: string[] } };
  mobile?: { executeAllowlist?: string[] };
  allowForMcp?: boolean;
}
export function resolveLimits(cfg: QakitLimits | undefined, ctx: { origin: "cli" | "studio" | "mcp" }): Required<...>;

// DbAdapter extension (backward compatible)
queryAll(sql: string, params?: unknown[] | Record<string, unknown>, opts?: { timeoutMs?: number; maxRows?: number }): Promise<Row[]>;
explain?(sql: string, params?: unknown[]): Promise<Row[]>;
listIndexes?(table: string): Promise<Row[]>;

// ActionContext addition
limits: ResolvedLimits;   // injected by runner, read by plugins
attachArtifact(name: string, path: string, mime: string): void; // already partially exists → unify
```

### 4.2 Security & NFR Checklist
- Allowlists are **Zod enums**, so validation happens before any library call.
- Hard caps are constants in code; config can only raise up to the hard cap.
- `NEVER_UNLOCKABLE_TAGS = [dos, rce, sqli, takeover, exploit, intrusive]`.
- Mongo pipeline guard: reject `$out`, `$merge`, `$function`, `$where`, `$accumulator`.
- Mobile hub auth: `headers`/`basicAuth` come from `$env`, redacted. `assertAllowedTargetUrl` gets an allowlisted `mobile.hubHosts` instead of userinfo in the URL.
- MCP origin uses default limits unless `allowForMcp`.

---

## 5. ADRs

**ADR-01 — Hybrid typed + allowlisted advanced actions**
- *Decision:* Typed actions for ~80% of use cases; one advanced action per pillar for the long tail.
- *Rejected:* typed-only (150+ actions, high maintenance); raw `options` passthrough (no Studio forms, breaks safety).
- *Consequence:* advanced actions need per-method schemas, but Studio/MCP still get full JSON Schema.

**ADR-02 — Shared base option schemas in `core`**
- *Decision:* `core/src/actions/options/*` exported publicly; plugins compose.
- *Consequence:* plugins depend on the `core` minor version; field names are consistent across pillars.

**ADR-03 — Configurable limits with hard caps and an MCP guard**
- *Decision:* `limits` in config. DB: `maxRows` only. Nuclei/k6/mobile: raisable up to hard caps. Destructive Nuclei tags are never unlockable. MCP sessions use defaults unless `allowForMcp`.
- *Rejected:* global `unsafeMode` (would violate the AGENTS.md read-only DB rule).

---

## 6. Backlog

### Wave 1 — v0.3.0 (P0)
| ID | Item |
|---|---|
| W1-01 | Fix BUG-01…09 (Studio CRUD/Run) + tests |
| W1-02 | Base option schemas + `resolveLimits` + `limits` in config schema + Studio "Effective Limits" card |
| W1-03 | **UI:** ClickOptions on click/dblclick/hover; selectOption label/index; mockRoute `mode: fulfill\|abort\|continue`; `ui.setChecked`; `ui.assertClass/assertCss/assertFocused/assertInViewport`; `ui.count`; `ui.locator` advanced |
| W1-04 | **API:** multipart `{filePath}`; `OPTIONS`; `ignoreHTTPSErrors`/`failOnStatusCode`/client certs; `api.extract` (JSONPath); `api.assertStatus` oneOf/range |
| W1-05 | **DB:** `db.listTables`, `db.describeTable`, `db.waitForRow`; `DbQueryOptions` (timeout, maxRows, namedParams) across 6 adapters |
| W1-06 | **Mobile:** class chain/image locators; `mobile.assertState`; install/remove/background/deepLink; `sessionId` on all actions; hub `headers`/`basicAuth`; `mobile.execute` advanced |
| W1-07 | **Perf:** k6 `scenarios/requests[]/checks/thresholds` + summary artifact; Lighthouse `categories/onlyAudits/extraHeaders/throttling` + HTML/JSON artifact; webVitals `networkProfile/cpuSlowdown/maxTbtMs` |
| W1-08 | **Security:** `SecurityBase` on all actions; nuclei `templates/excludeIds/headers/rateLimit` + SARIF; `auditTls`, `auditMixedContent`, `auditRedirect` |
| W1-09 | Docs (README per pillar, action catalog regenerated), MCP schema snapshot test, release v0.3.0 |

### Wave 2 — v0.3.x (P1)
UI: waitForRequest/Event, keyboard/mouse low-level, geolocation/permissions/device emulation, getCookies/loadStorageState, screenshot mask/clip, soft asserts, aria snapshot · API: JSON Schema assert, response time, `api.pollUntil`, UI↔API storageState share · DB: `db.mongoQuery`, rich matchers (isNull/in/ne/type), snapshot compare, `db.explain`, read-only tx · Mobile: drag/pinch/scrollByPercent, orientation, geolocation, clipboard, notifications, permissions, push/pull file · Perf: k6 TLS/tags/out json, Lighthouse screenEmulation/best-practices · Security: full CSP parser + Permissions-Policy/COOP/COEP, expanded exposure regexes, `auditRateLimit`.

### Wave 3 — v0.4.0 (P2)
UI visual diff (`toHaveScreenshot`), HAR record/replay, axe a11y · API GraphQL helper, defaults · DB multi-result sets, declarative ssl/pool config · Mobile screen recording, device info, perf data, network toggles · Perf k6 external script (allowlisted path), LH presets · Security ZAP baseline, SCA `auditDeps`.

---

## 7. Open Questions for Approval
1. Approve **Wave 1** scope as listed (one release `v0.3.0`)?
2. Hard caps proposed: `k6.maxVus ≤ 5000`, `k6.maxDurationSec ≤ 3600`, `nuclei.maxRateLimit ≤ 500`, `db.maxRows ≤ 100000`. OK?
3. `limits.allowForMcp` default `false`. OK?
