# Quickstart — Your First Passing Test in 5 Minutes

> **Prerequisites:** Node.js `>= 22.5.0` and `pnpm`. Zero cloud accounts or API keys required.

## 1. Fastest Start via `npx` (1 Minute)

```bash
# Scaffold a workspace (optionally pre-wire plugins: perf, security, mobile, postgres, mysql, mssql, oracle, mongodb)
npx qakit-pw init --dir ./my-qa-project --with perf,security

# Launch Local Visual Studio (auto-discovers qakit.config.ts & opens browser)
cd my-qa-project && npx qakit-pw studio
```

## 2. Clone & Verify the Monorepo Demo (2 Minutes)

```bash
# Clone and install dependencies
git clone https://github.com/nhannguyen0120/qakit-playwright.git
cd qakit-playwright
pnpm install

# Install Playwright Chromium browser
pnpm --filter @qakit-pw/core exec playwright install chromium

# Build all packages and run the Multi-App E2E Demo (Storefront UI + API + SQLite + Admin UI)
pnpm build
pnpm --filter @qakit-pw/example-multi-app-demo demo
```

Expected output:
```text
Suite: Multi-App E2E Smoke Suite [PASSED] (workers=1, 2 passed, 0 failed)
  Test: Storefront checkout creates order in DB (app=storefront, worker-1) [PASSED]
  Test: Admin approves order and verifies via API and DB (app=admin, worker-1) [PASSED]
```

## 3. Launch Local Visual Studio (`pnpm studio`)

```bash
pnpm studio
```

Studio opens automatically at **http://127.0.0.1:4320**. From the Dashboard you can inspect workspace health, view the execution regression trend, edit YAML visually, record browser flows via Playwright Codegen, query read-only databases, and open Official Allure 3, Offline HTML, SARIF, or Playwright Trace Viewer.

![qakit Studio Dashboard](./assets/studio-dashboard.png)

## 4. CLI Doctor & Validation

```bash
# Verify Node.js, Playwright browser, config, and DB readiness
npx qakit-pw doctor --config ./my-qa-project/qakit.config.ts

# Validate your YAML test assets offline
npx qakit-pw validate ./my-qa-project/suites/smoke.suite.json --config ./my-qa-project/qakit.config.ts
```

## Next Steps
- Connect Cursor, Claude Code, or Antigravity via MCP: [docs/mcp-setup.md](./mcp-setup.md)
- Add deterministic Playwright runs to GitHub Actions: [docs/ci-github-actions.md](./ci-github-actions.md)
- Read the architecture guide: [docs/architecture.md](./architecture.md)
