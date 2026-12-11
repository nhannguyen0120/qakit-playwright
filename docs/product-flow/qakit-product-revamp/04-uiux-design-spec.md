# Stage 04 — UI/UX Design Specification (`uiux-orchestrator`)

> **Product:** `qakit` v0.2.0 — Local Visual Studio (`@qakit/studio`) & Public Product Showcase (`docs/index.html`)
> **Upstream Inputs:** [01-seo-competitors.md](./01-seo-competitors.md), [03-po-product-brief.md](./03-po-product-brief.md)
> **Pipeline Applied:** `ui-ux-pro-max` → `frontend-design` → `impeccable` → `taste-skill` → `design-engineering-craft` → `unslop`

---

## 1. Platform, Stack & Surface Modes

| Surface | Path | Platform & Stack | Surface Mode (`impeccable`) |
| :--- | :--- | :--- | :--- |
| **Local Visual Studio** | `packages/studio/src/ui/*` | Web Desktop + Responsive (`>= 768px` optimal, `>= 375px` safe), zero-build TypeScript-rendered semantic HTML/CSS/JS | **Operate** (high-clarity IDE/workbench density) |
| **Public Product Showcase** | `docs/index.html` | Static Web (Desktop + Mobile `375px`–`1440px`), semantic HTML5 + critical inline CSS + JSON-LD | **Persuade + Read** (editorial clarity, proof-first) |

---

## 2. Aesthetic Direction & Design Tokens

### 2.1 Color System (Eliminates Generic `#0b0f19` + `#6366f1` AI-Slop)
Anchored on **Playwright Emerald** (`#10b981` dark / `#047857` light) for precision QA identity, paired with neutral graphite/stone surfaces and WCAG AA (`>= 4.5:1`) text contrast.

| Token | Graphite Dark (Studio Default) | Editorial Light (Studio & Showcase) | Purpose |
| :--- | :--- | :--- | :--- |
| `--bg` | `#0d1117` | `#fafaf9` | App canvas |
| `--surface` | `#161b22` | `#ffffff` | Panels, cards, sidebar |
| `--surface-2` | `#1f2630` | `#f4f4f5` | Hover states, secondary buttons |
| `--border` | `#2b3340` | `#e4e4e7` | Crisp `1px` hairline dividers |
| `--text` | `#f0f3f6` | `#18181b` | Primary ink (`> 12:1` contrast) |
| `--muted` | `#8b949e` | `#52525b` | Secondary labels (`>= 4.8:1` contrast) |
| `--accent` | `#10b981` | `#047857` | Primary CTA, active focus, QA brand |
| `--accent-hover` | `#059669` | `#065f46` | Primary CTA hover |
| `--accent-soft` | `rgba(16, 185, 129, 0.14)` | `rgba(4, 120, 87, 0.10)` | Active nav pill, subtle highlight |
| `--pass` | `#22c55e` | `#15803d` | Passing tests / healthy checks |
| `--fail` | `#f87171` | `#dc2626` | Failed assertions / destructive actions |
| `--warn` | `#fbbf24` | `#b45309` | Warnings, teardown (`afterSteps`), dirty state |
| `--code-bg` | `#0a0d12` | `#18181b` | Code & YAML editor well |
| `--code-fg` | `#e2e8f0` | `#f4f4f5` | Monospace code text |

*(Legacy developer themes `tokyo` and `dracula` remain available in the Theme selector for power users, while `graphite` and `light` are the flagship themes.)*

### 2.2 Typography & Spacing
- **UI Sans:** `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`
- **Technical Mono:** `'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`
- **Tabular Numbers:** `font-variant-numeric: tabular-nums` enforced on KPI numbers, pass rates, durations (`ms`), row counts, and step indices.
- **Concentric Radii:** `10px` panels/modals, `7px` inputs/buttons/step-cards, `5px` chips/badges.
- **Iconography:** Unified inline SVG icons (`16×16`, `stroke-width: 1.75`, `currentColor`) across sidebar, toolbar, and actions — **zero emojis used as UI icons**.

---

## 3. Layout & Navigation Architecture

### 3.1 Studio Top Command Bar (Decluttered from 7 Dropdowns → Focused Workbench Bar)
- **Left:** `qakit` SVG mark + `Studio` wordmark + live Workspace Health indicator pill (clickable → jumps to Config/Health).
- **Center/Right (Compact Grouped Controls):**
  1. `⌘K` Quick Jump button
  2. **Context Group:** `App` (`#global-app`) + `Env` (`#global-env`) + `Browser` (`#global-browser`)
  3. **Run Options Popover Button (`#btn-run-opts`):** Displays compact live summary (e.g. `Headless · Trace On`) and toggles a clean origin-aware popover containing `#global-run-mode` (`Headless / Headed / Debug Slow`), `#global-trace-mode` (`All Runs / On Failure / Off`), and `#global-shot-mode` (`On Failure / Every Step`).
  4. **Theme Selector (`#theme-select`):** `Graphite Dark`, `Editorial Light`, `Tokyo Night`, `Dracula`.

### 3.2 Studio Sidebar Navigation (Grouped, Icon-Led, Unnumbered)
Replaces `1. Dashboard … 8. Report` with semantic QA workflow groups (preserving exact `data-nav` attributes for full compatibility):
- **WORKSPACE:** `Dashboard` (`dashboard`), `Test Cases` (`testcase`), `Test Suites` (`suite`), `Test Data` (`data`)
- **EXPLORE:** `Recording` (`recording`), `Database` (`database`)
- **INSIGHTS:** `Reports` (`report`), `Config & MCP` (`config`)

### 3.3 Responsive Behavior
- **Desktop (`>= 1024px`):** `220px` fixed sidebar + `272px` asset tree pane + fluid workspace canvas.
- **Tablet / Compact (`< 960px`):** Sidebar collapses to horizontal scrollable tab strip; split panes stack cleanly without horizontal overflow.

---

## 4. Key Screen Flows & Upgrades

1. **Dashboard (TTV < 60s Upgrade):**
   - **Workspace Health Strip** (powered by `GET /api/health`): Shows Node version, Playwright Chromium readiness, configured Apps/DBs, and asset counts (`tests`, `suites`, `data`).
   - **Quickstart Action Strip:** 3 concrete 1-click actions — `Run Demo Suite` (runs first suite or opens Suite tab), `Record Browser Flow` (jumps to Recording), `Connect AI Agent (MCP)` (jumps to Config & MCP copy card).
   - **KPI Summary Cards** (`Total Runs`, `Overall Pass Rate`, `Suites Tracked`, `Active App`) + Recent Runs & Suite Health table.
2. **Test Case Authoring (Zero-Friction Daily Loop):**
   - **In-App Modal Dialogs** replace all `window.prompt()` / `window.confirm()` calls for `+ Folder`, `+ YAML`, `Rename/Move`, and `Delete`.
   - **Live Validation Pill** on editor toolbar showing `Valid (N steps)` in green or `N missing required fields` in amber before saving/running.
   - **1-Click Duplicate Step** (`Dup` button alongside `↑`, `↓`, `×` on each step card) + `Ctrl/Cmd+S` keyboard shortcut to save YAML immediately.
3. **Report & Evidence View (Developer Bug Handoff):**
   - Preserves Overview, Official Allure 3, and Embedded Playwright Trace Viewer sub-tabs.
   - Adds **1-Click Copy Failure Summary (Markdown)** (`#btn-copy-md-summary`) generating a clean Jira/GitHub-ready report with suite/test name, failed step, error message, and duration.
4. **Public Showcase (`docs/index.html`):**
   - Editorial Light layout: Sticky top nav → Direct-answer Hero with single `<h1>`, 3-command runnable Quickstart card, and clear CTAs → Architectural 3-Layer Visual → Honest 5-Competitor Comparison Table (`qakit` vs Katalon, Robot Framework, Raw Playwright, Maestro, Cloud SaaS) → Feature Deep-Dive (Asymmetric 2-column alternating layout, NOT monotonous 3-card icon wallpaper) → FAQ section (matching `FAQPage` JSON-LD) → Clean Footer.

---

## 5. Component & 5-State Matrix

| Component | Default | Empty | Loading | Error | Disabled |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Dashboard Health & KPIs** | Shows health badges, 4 tabular KPIs, Quickstart strip, suite table | Shows Quickstart onboarding card ("Run your first suite or record a flow") | Skeleton shimmer bars (no layout shift) | Inline alert card with Retry button | — |
| **Asset Folder Tree** | Expandable folders with hover actions (`+`, `▶`, `✎`, `×`) & pass/fail dots | Guided empty card with `+ Create First YAML` & `+ New Folder` buttons | Subtle "Loading workspace..." state | Inline error banner with Reload button | Actions disabled during active save/move |
| **Test Case Editor** | Visual/Raw YAML toggle, Live Validation Pill, Case pills, Step cards | Empty canvas prompting "Select a YAML asset or create one" with CTA | Loading file indicator | Validation banner with file path & actionable fix hint | Run/Save buttons show busy label while running |
| **In-App Modal (`#dialog-backdrop`)** | Focused input or confirmation prompt with `Enter` / `Escape` support | — | Confirm button disabled while submitting | Inline red validation message inside modal | Confirm disabled when required input is blank |
| **Database Explorer** | Read-only SQL badge, table chips, SQL editor, results table | "No database configured for this app" with `qakit.config.ts` hint | "Running read-only query..." button state | Red SQL guard / DB error block with exact reason | Run Query disabled when SQL textarea is empty |
| **Reports & Trace** | Sub-tabs (Overview, Allure 3, Trace), filter pills, Copy Markdown button | "No test runs yet" with CTA to Dashboard / Test Cases | Live streaming step log with pulse indicator on active run | Clear failure trace + Copy Markdown summary | Allure / Trace buttons disabled if artifacts absent |

---

## 6. Interaction, Motion & Accessibility Rules
- **Motion:** Fast, subtle, interruptible transitions (`140ms ease-out` on borders/surfaces/popovers); respects `@media (prefers-reduced-motion: reduce)`.
- **Keyboard First:** `Ctrl/Cmd+K` Command Palette, `Ctrl/Cmd+S` Save active Test Case / Suite / Data file, `Escape` closes all modals and popovers, visible `:focus-visible` outline (`2px solid var(--accent)`).
- **Accessibility:** Semantic `<header>`, `<nav>`, `<main>`, `<section>`, `role="dialog"`, `aria-modal="true"`, `aria-label` on all icon-only buttons, WCAG AA contrast (`>= 4.5:1`).

---

## 7. Unslop & Accessibility Sign-Off (Design Gate)
- [x] **UI Tells Removed:** Replaced `#0b0f19`/`#6366f1` dark-indigo palette with Playwright Emerald + Graphite/Editorial Light; removed `"SMART STUDIO"` badge spam; removed numbered `1. Dashboard` nav items; replaced all `prompt()`/`confirm()` with in-app modals; zero emoji icons.
- [x] **Copy Tells Rewritten:** Replaced generic filler with concrete QA microcopy (`Run Suite`, `Copy Failure Summary`, `Read-Only SQL Guard Active`).
- [x] **Verdict:** `READY FOR BA & SA`
