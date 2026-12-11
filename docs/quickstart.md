# Quickstart — Your First Passing Test in 5 Minutes

> **Prerequisites:** Node.js `>= 22.5.0` and `pnpm`. Zero cloud accounts or API keys required.

## 1. Install & Verify the Demo (2 Minutes)

```bash
# Clone and install dependencies
git clone https://github.com/nhannguyen0120/qakit-playwright.git
cd qakit-playwright
pnpm install

# Install Playwright Chromium browser
npx playwright install chromium

# Build all packages and run the Multi-App E2E Demo (Storefront UI + API + SQLite + Admin UI)
pnpm build
pnpm --filter @qakit/example-multi-app-demo demo
```

Expected output:
```text
Suite: Multi-App E2E Smoke Suite [PASSED] (workers=1, 2 passed, 0 failed)
  Test: Storefront checkout creates order in DB (app=storefront, worker-1) [PASSED]
  Test: Admin approves order and verifies via API and DB (app=admin, worker-1) [PASSED]
```

## 2. Launch Local Visual Studio (1 Minute)

```bash
node packages/cli/dist/index.js studio --config examples/multi-app-demo/qakit.config.ts --port 4320
```

Open **http://127.0.0.1:4320** in your browser. From the Dashboard you can inspect workspace health, view the execution regression trend, edit YAML visually, record browser flows via Playwright Codegen, query read-only SQLite tables, and open Official Allure 3 or Playwright Trace Viewer.

![qakit Studio Dashboard](./assets/studio-dashboard.png)

## 3. Scaffold Your Own Project (2 Minutes)

```bash
# Scaffold tests/, suites/, data/, qakit.config.ts, .env.example, and VS Code JSON Schemas
node packages/cli/dist/index.js init --dir ./my-qa-project

# Verify Node.js, Playwright browser, config, and DB readiness
node packages/cli/dist/index.js doctor --config ./my-qa-project/qakit.config.ts

# Validate your YAML test assets offline
node packages/cli/dist/index.js validate ./my-qa-project/suites/smoke.suite.json --config ./my-qa-project/qakit.config.ts
```

## Next Steps
- Connect Cursor, Claude Code, or Antigravity via MCP: [docs/mcp-setup.md](./mcp-setup.md)
- Add deterministic Playwright runs to GitHub Actions: [docs/ci-github-actions.md](./ci-github-actions.md)
- Read the architecture guide: [docs/architecture.md](./architecture.md)
