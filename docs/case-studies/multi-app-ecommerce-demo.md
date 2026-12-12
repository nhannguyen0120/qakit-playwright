# Sample Case Study — Multi-App E-Commerce Checkout & Admin Approval (Synthetic Demo)

> **Transparency Note:** This case study documents the **reproducible synthetic sample application** included in this repository (`examples/multi-app-demo/`). It is a verifiable demo benchmark, not a third-party customer endorsement.

---

## Scenario
An e-commerce system consists of two separate web apps sharing a backend order database:
1. **Storefront (`app: storefront`):** Customer logs in and places an order.
2. **Admin Portal (`app: admin`):** Operations user approves the order; backend exposes a status API and updates the `orders` table.

## Implementation in `qakit`
- **Config:** `examples/multi-app-demo/qakit.config.ts` registers both `storefront` and `admin` apps plus read-only SQLite connection (`demo.db`) and typed App Actions (`actions/storefront.actions.ts`, `actions/admin.actions.ts`).
- **Test Data:** `examples/multi-app-demo/data/checkout.data.ts` supplies customer credentials and order items bound via `$data.*`.
- **Declarative YAML Assets:**
  - `tests/storefront-checkout.yaml` (UI login → place order → `db.assertRow` confirms `PENDING` order in DB)
  - `tests/admin-approve.yaml` (UI approve → `api.request` + `api.assertStatus` → `db.assertRow` confirms `APPROVED` status)
- **Suite:** `suites/smoke.suite.json` orchestrates both apps in one deterministic run.

## Verified Reproducible Benchmark
Running `pnpm --filter @qakit-pw/example-multi-app-demo demo` on Node.js 22+ with Playwright Chromium:
- **Tests Executed:** 2 multi-layer tests (7 total steps across UI, HTTP API, and Read-Only SQLite)
- **Result:** `2 passed, 0 failed` in **~1.7 seconds**
- **Artifacts Generated:** Official Allure 3 results, Playwright Trace Viewer `.zip`, and Studio Execution History trend entry.

## Reproduce It Yourself
```bash
pnpm build
pnpm --filter @qakit-pw/example-multi-app-demo demo
```
