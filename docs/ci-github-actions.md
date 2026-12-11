# CI/CD Guide — Deterministic Playwright Runs on GitHub Actions

Once YAML tests and `$data` modules are committed to Git, run them deterministically in CI with zero LLM calls and full Playwright Trace + Allure 3 + JUnit XML artifacts.

## Production Workflow (`.github/workflows/qakit-e2e.yml`)

```yaml
name: qakit E2E Regression

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

jobs:
  e2e:
    runs-on: ubuntu-latest
    timeout-minutes: 20
    steps:
      - uses: actions/checkout@v4

      - uses: pnpm/action-setup@v4

      - uses: actions/setup-node@v4
        with:
          node-version: "22"
          cache: "pnpm"

      - name: Install dependencies
        run: pnpm install --frozen-lockfile

      - name: Install Playwright Chromium
        run: npx playwright install --with-deps chromium

      - name: Validate YAML & Suite contracts offline
        run: npx qakit validate suites/smoke.suite.json --config qakit.config.ts

      - name: Run Playwright regression suite
        run: |
          npx qakit run suites/smoke.suite.json \
            --config qakit.config.ts \
            --browser chromium \
            --workers 2 \
            --screenshot-on-failure \
            --trace retain-on-failure \
            --report junit --report-file reports/junit.xml \
            --allure-results .qakit/allure-results

      - name: Upload test reports & traces
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: qakit-reports
          path: |
            reports/
            .qakit/allure-results/
            .qakit/artifacts/
          retention-days: 14
```

## Parallel Sharding Across Runners
Split large suites deterministically across multiple matrix jobs with `--shard <index>/<total>`:

```bash
npx qakit run suites/regression.suite.json --config qakit.config.ts --shard 1/4 --workers 2
```
