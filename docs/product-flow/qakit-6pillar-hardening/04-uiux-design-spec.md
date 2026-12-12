# Stage 04 — UI/UX Design Spec (`@qakit/studio` & Unified HTML Report)

## Visual & Accessibility Standards
- Follow existing **Playwright Emerald** design tokens (`Graphite Dark` & `Editorial Light`), `tabular-nums` (`.num`), WCAG AA contrast, `aria-label`, keyboard-accessible controls, and `escapeHtml()` on all dynamic DOM sinks.

## Studio & Report Surfaces
1. **Reports Tab (`client.ts`) & Offline HTML (`reporter.ts`):**
   - **Perf Card:** Metric pills for `LCP`, `CLS`, `INP`, `TTFB`, `FCP`, k6 `p95`/`p99`/`RPS`/`errorRate`, Lighthouse `Performance`/`Accessibility`/`SEO`.
   - **Security Card:** Severity badge bar (`critical`, `high`, `medium`, `low`, `info`), structured findings table (`ruleId`, `severity`, `target`, `detail`), and **Export SARIF** button.
   - **Mobile Card:** Platform/device metadata badge + inline step screenshot preview.
   - **DB Card:** Dialect badge, row count, truncation warning banner if capped.
2. **Database Workbench (`client.ts`):**
   - Dialect-aware table preview quoting (`"` Postgres/SQLite/Oracle, `` ` `` MySQL/MariaDB, `[]` MSSQL, collection preview for MongoDB).
   - Collapsible **Schema / Columns** drawer (`/api/db/columns`), JSON `params` input field, and `truncated` / `totalRows` warning banner.
3. **Test Suites & Config (`client.ts`):**
   - Suite **Tags / Exclude Tags / Shard** inputs passed to `POST /api/run/stream`.
   - Config tab **Reload Config** button (`POST /api/config/reload`) and real DB `dialect` display even for `createDbAdapter()`.
