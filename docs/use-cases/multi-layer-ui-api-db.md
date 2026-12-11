# Use Case — Unifying Web UI, HTTP API, and Read-Only SQL in One Flow

Real business workflows rarely stop at a single browser click. A checkout bug might render "Success" in the browser while failing to persist an order row or returning a 500 on an admin webhook.

## The `qakit` Multi-Layer Pattern
In one declarative YAML asset (`examples/multi-app-demo/tests/admin-approve.yaml`):
1. **Web UI (`admin.approveLatestOrder`):** Log into the Admin portal and click Approve using Playwright auto-waiting locators.
2. **HTTP API (`api.request` + `api.assertStatus`):** Verify the REST endpoint returns `200 OK` and expected payload via Playwright `APIRequestContext`.
3. **Read-Only SQL (`db.assertRow`):** Confirm the order status in SQLite/PostgreSQL/MySQL is updated to `APPROVED` — without ever granting write permissions to the test runner.

## Why Teams Adopt This Pattern
- **Single failure trace:** One run report shows UI step timings, API responses, and SQL row assertions side by side.
- **Zero tool switching:** No stitching together Postman + Cypress/Playwright + manual SQL scripts.
- **Safe in staging:** Dual-layer read-only SQL guards prevent accidental `DELETE`/`UPDATE` queries.
