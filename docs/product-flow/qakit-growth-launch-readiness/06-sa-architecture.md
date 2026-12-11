# Stage 06 — Solution Architecture & Contracts (`qakit` v0.2.0 Launch Readiness)

> **Initiative:** `qakit` v0.2.0 In-Repo Launch Readiness (`QAKit_Product_Growth_Roadmap.md`)
> **Upstream Inputs:** [04-uiux-design-spec.md](./04-uiux-design-spec.md), [05-ba-requirements.md](./05-ba-requirements.md)

---

## 1. Impact & Boundary Map
| Package / Dir | Files Touched | Layer | Invariants Preserved |
| :--- | :--- | :---: | :--- |
| **`packages/core`** | `src/security/sql-guard.ts`, `test/security.test.ts`, `package.json`, `README.md` | Layer 1 (`core`) | Zero new deps; headless; `stripCommentsAndStrings` handles `\\` escapes inside `'...'` without breaking `''` escapes or legitimate Windows paths. |
| **`packages/studio`** | `src/server.ts` (`recentRuns: records.slice(0, 12)`), `src/ui/markup.ts` (`tabindex="0" role="button"` on `.nav-item`), `src/ui/client.ts` (Dashboard Trend Card + sidebar keydown + step `aria-label`), `package.json`, `README.md` | Layer 2 (`studio`) | Zero new deps; all new DOM interpolations use `escapeHtml()`; CSP & localhost guards unchanged. |
| **`packages/cli`, `mcp`, `db-postgres`, `db-mysql`** | `package.json` (`0.2.0` + OSS metadata), `README.md`, `cli/src/index.ts` (`0.2.0`), `mcp/src/server.ts` (`0.2.0`) | Layer 1–2 | `"files": ["dist", "README.md"]` verified clean by `npm pack --dry-run`. |
| **Root & `docs/` & `.github/`** | `package.json` (`0.2.0`), `CHANGELOG.md`, `README.md`, `BETA_TESTING.md`, `ROADMAP.md`, `docs/assets/*.png` (4 real PNGs), `docs/*.md`, `docs/index.html`, `docs/README.vi.md`, `.github/ISSUE_TEMPLATE/*`, `.github/PULL_REQUEST_TEMPLATE.md`, `.github/DISCUSSION_TEMPLATE/beta-feedback.yml` | OSS Docs / Release | Zero runtime coupling; clean-room OSS; synthetic demo case study explicitly labeled. |

---

## 2. Key Technical Contracts

### 2.1 SQL Guard Backslash-Escape Handling (`packages/core/src/security/sql-guard.ts`)
Inside the single-quoted string branch (`ch === "'"`), consume `\\` as 2 characters and **explicitly reject `\'`** (fail-closed across SQLite, PostgreSQL, and MySQL):
```ts
if (sql[i] === "\\") {
  if (sql[i + 1] === "\\") {
    i += 2;
    continue;
  }
  if (sql[i + 1] === "'") {
    throw new Error(
      "Read-only SQL guard: backslash-escaped quote (\\') is not allowed; use standard SQL '' escaping or parameterized queries.",
    );
  }
}
if (sql[i] === "'" && sql[i + 1] === "'") {
  i += 2;
  continue;
}
```
- **Why fail-closed across all 3 dialects:**
  - `SELECT 'a\'' UNION DELETE FROM users --'` → hits `\'` → **BLOCKED**
  - `SELECT 'a\'; DELETE FROM users --'` → hits `\'` → **BLOCKED** (prevents SQLite/PG parser differential!)
  - `SELECT 'C:\\data\\file.txt'` → `\\` consumed as 2 chars each → **ALLOWED**
  - `SELECT 'abc\\'; DELETE FROM users` → `\\` consumed, `'` closes string, `; DELETE` exposed → **BLOCKED**
  - `SELECT 'O''Brien'` → standard `''` escape → **ALLOWED**

### 2.2 Dashboard Trend Card Contract (`GET /api/dashboard`)
- `recentRuns` returns `records.slice(0, 12)` (each item has `{ id, name, status, durationMs, timestamp, passedCount, failedCount }`).
- Clicking any trend bar `[data-dash-rep="<id>"]` sets `state.selectedReportId = id` and calls `switchTab('report')`.

### 2.3 npm Package Metadata & Tarball Contract (All 6 Packages)
Each publishable package (`@qakit/core`, `@qakit/cli`, `@qakit/studio`, `@qakit/mcp`, `@qakit/db-postgres`, `@qakit/db-mysql`) MUST declare:
- `"version": "0.2.0"`
- `"description"` & `"keywords"` (tailored per package)
- `"publishConfig": { "access": "public" }` (required for scoped `@qakit/*` npm publishing)
- `"files": ["dist", "README.md"]`
- `"engines": { "node": ">=22.5.0" }`
- `"repository": { "type": "git", "url": "https://github.com/nhannguyen0120/qakit-playwright.git", "directory": "packages/<pkg>" }`
- `"homepage": "https://github.com/nhannguyen0120/qakit-playwright#readme"`
- `"bugs": { "url": "https://github.com/nhannguyen0120/qakit-playwright/issues" }`

---

## 3. ADR — Real Screenshot Capture via Ephemeral Playwright Script
- **Decision:** Use a temporary scratch Playwright script (`<artifactDir>/scratch/capture-screenshots.mjs`) against the live local `qakit studio` + `examples/multi-app-demo` server to capture 4 crisp `1280×800` PNGs into `docs/assets/`, leaving zero extra tooling files inside the repository.
- **Trade-offs:** 100% authentic screenshots of the exact shipped v0.2.0 Studio UI without adding screenshot dependencies to `package.json`.

---

## 4. Independent SA Subagent Cross-Review
- **Reviewer:** Independent `research` subagent (`SA Architecture Reviewer`, conversation `192d8e6e-3274-456a-9ef9-a2ba875d746d`)
- **Round 1 Verdict:** `CHANGES_REQUESTED` — caught critical SQLite/PostgreSQL parser differential (`SELECT 'a\'; DELETE FROM users --'`) if `\'` were silently consumed, plus missing `"publishConfig": { "access": "public" }` for scoped `@qakit/*` packages.
- **Resolution:** Updated Section 2.1 to fail-closed (consume `\\`, explicitly throw on `\'`) and Section 2.3 with `publishConfig`, `description`, `keywords`. **SA Gate Resolved → Proceeding to DEV.**
