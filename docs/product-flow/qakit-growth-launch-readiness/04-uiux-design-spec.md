# Stage 04 — UI/UX Design Spec (`uiux-orchestrator` — Launch Readiness & Dashboard Trend)

> **Initiative:** `qakit` v0.2.0 Launch Readiness (Dashboard Regression Trend, A11y Polish, Real Screenshot Showcase & Docs Visual Craft)
> **Upstream Inputs:** [03-po-product-brief.md](./03-po-product-brief.md), [qakit-product-revamp/04-uiux-design-spec.md](../qakit-product-revamp/04-uiux-design-spec.md)

---

## 1. Studio UI Delta (Operate Mode)

### 1.1 Dashboard Execution History & Regression Trend Card (Roadmap P1 #6)
- **Placement:** Directly below the 4-card KPI grid and above the Test Suites table on the Dashboard tab.
- **Visual Design (`taste-skill` + `impeccable`):**
  - Clean 2-column horizontal summary inside a single `.card` (`id="dashboard-trend-card"`):
    - **Left:** Header `"Recent Execution Trend"` + summary chips (`Pass` / `Fail` counts across last 12 runs, average duration in `ms` with `tabular-nums`).
    - **Right:** Interactive vertical bar strip (up to 12 most recent runs, oldest → newest) where bar height is proportional to duration, green (`--pass`) for passed runs and crimson (`--fail`) for failed runs, with accessible `title` tooltip (`"<name> · <status> · <durationMs>ms"`) and click-to-inspect jumping straight to that run in the Reports tab.
- **5-State Matrix:**
  | State | Behavior |
  | :--- | :--- |
  | **Default** | Displays 1–12 clickable pass/fail trend bars + avg duration + pass/fail chip summary |
  | **Empty** | Displays concise muted hint: `"Run a test or suite to populate execution history and regression trends."` |
  | **Loading** | Covered by Dashboard loading card |
  | **Error** | Graceful fallback (omits trend card without crashing Dashboard if `recentRuns` absent) |
  | **Disabled** | N/A |

### 1.2 Keyboard & Screen-Reader Accessibility Polish (`QA-02`, `QA-03`)
- Sidebar `.nav-item` controls gain `tabindex="0"` and `role="button"`, plus `Enter`/`Space` keyboard activation so keyboard-only users can navigate all 8 views without relying solely on `Ctrl+K`.
- Step action icon buttons (`⧉`, `↑`, `↓`, `×`) gain explicit `aria-label` attributes (`Duplicate step`, `Move step up`, `Move step down`, `Delete step`).

---

## 2. Visual Proof & Showcase Media (`docs/assets/` + `docs/index.html` + `README.md`)
- **4 Real Playwright Chromium Screenshots (`1280×800`, crisp 1×/2×, zero synthetic mockups):**
  1. `docs/assets/studio-dashboard.png` — Graphite Dark Dashboard populated with real `multi-app-demo` run history, Regression Trend bars, Health strip, and Quickstart.
  2. `docs/assets/studio-testcase.png` — Test Case Folder Tree + Visual Builder + Live Validation Pill (`Valid · N step(s)`).
  3. `docs/assets/studio-report.png` — Reports tab showing Pass Rate donut, step timeline, Copy Markdown Summary, Allure 3 & Trace Viewer controls.
  4. `docs/assets/studio-light-theme.png` — Editorial Light theme view proving high-contrast daylight craft.
- **Showcase (`docs/index.html`) Integration:** Embed `assets/studio-dashboard.png` in a dedicated Studio Visual Proof section with explicit `width="1280" height="800"`, `loading="lazy"`, descriptive `alt`, and hairline border (`CLS = 0`).

---

## 3. Unslop & Accessibility Sign-Off
- Zero emoji icons, zero AI hype copy, explicit `width`/`height` on all `<img>` tags, WCAG AA contrast (`>= 4.5:1`), full keyboard tab/activate navigation on sidebar.
