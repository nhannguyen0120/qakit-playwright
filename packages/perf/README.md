# `@qakit-pw/perf`

Optional performance testing plugin for **qakit**:
- `perf.webVitals` — Measure TTFB, FCP, DOM Content Loaded, and Load timing directly on Playwright Chromium (0 external binaries).
- `perf.k6Load` — Run Grafana **k6** HTTP load tests from declarative YAML with strict target origin allowlisting and safety caps (`vus <= 50`, `durationSec <= 60` by default).
- `perf.lighthouse` — Run **Lighthouse** CLI audits with temp-file JSON output and score thresholds.

See [docs/plugins.md](https://github.com/nhannguyen0120/qakit-playwright/blob/main/docs/plugins.md). License: **Apache-2.0**.
