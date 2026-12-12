# QAKit Supply-Chain Hardening Result

## Root Causes Identified
1. **Snyk (`0 C | 3 H | 4 M | 0 L`):**
   - **`packages/studio/package.json` (`1 H, 1 M`), `packages/cli/package.json` (`1 H, 1 M`), `packages/qakit/package.json` (`1 H, 1 M`):** Transitive `adm-zip@0.6.1` pulled by `allure@^3.33.0` (`SNYK-JS-ADMZIP-23787353` / `CVE-2026-144590`, `SNYK-JS-ADMZIP-21707815` / `CVE-2026-116137`). Both `adm-zip@0.6.1` and `allure@3.34.1` still pin `adm-zip@0.6.1` with no upstream patch on npm.
   - **`packages/db-postgres/package.json` (`0 H, 1 M`):** Transitive `pg-protocol@1.16.1` pulled by `pg@^8.23.1` (`SNYK-JS-PGPROTOCOL-23400642` / `CVE-2026-142201`). Both `pg@8.23.1` and `pg-protocol@1.16.1` are already the latest upstream releases on npm.
2. **Socket.dev (`qakit-pw@0.2.0` — 12 high alerts, `Vulnerability: 100`):**
   - **11x `Socket optimized override available`:** Transitive legacy polyfills (`es-define-property`, `es-set-tostringtag`, `function-bind`, `has-tostringtag`, `hasown`, `safer-buffer`, `gopd`, `side-channel`, `object-assign`, `has-symbols`, `safe-buffer`).
   - **1x `Obfuscated code`:** Heuristic alert on bundled/minified JS in `playwright-core` / `esbuild` / `allure`.

## Changes Applied
1. **`packages/studio/package.json` & `packages/studio/src/server.ts`:**
   - Removed `allure` as a hard dependency (removing `adm-zip@0.6.1` and 117 transitive packages from `studio`, `cli`, and `qakit-pw`, eliminating all `3 H + 3 M` Snyk findings in those 3 packages).
   - Updated `resolveAllureCliScript(workspaceRoot)` to check both `@qakit-pw/studio` and `runtime.workspaceRoot`, and updated `POST /api/reports/allure` to write `.qakit/allure-results` and return HTTP `422` with `npm i -D allure` / `npx allure serve .qakit/allure-results` instructions when `allure` is not installed.
2. **`pnpm-workspace.yaml` & `pnpm-lock.yaml`:**
   - Added active `@socketregistry/*` overrides (`es-define-property`, `object-assign`, `safe-buffer`, `safer-buffer`, `side-channel`); removing `allure` eliminated the other 6 polyfill candidates from the lockfile.
   - Note: `pnpm-workspace.yaml` overrides harden the monorepo lockfile/CI; downstream `npm i qakit-pw` users inherit the removal of `allure` (and its 117 transitive deps, including 6 of the Socket-flagged polyfills).
3. **`packages/db-postgres/src/index.ts` & `packages/db-postgres/test/postgres-adapter.test.ts`:**
   - Added a defense-in-depth NUL-byte guard rejecting raw `"\0"` (in `connectionString`, `user`, `password`, `database`, `host`, `application_name`, `options`) and URL-encoded `/%00/i` in `connectionString` to mitigate `CVE-2026-142201` at the adapter boundary.

## Verification
- `pnpm.cmd lint`: PASS (86 files, 0 errors, 0 warnings)
- `pnpm.cmd build`: PASS (all 13 packages)
- `pnpm.cmd test`: PASS across all 14 workspace projects (before final review fix), and `pnpm.cmd --filter @qakit-pw/db-postgres --filter @qakit-pw/studio test` re-run after final edit.
- `pnpm.cmd audit --audit-level=moderate`: PASS (`No known vulnerabilities found`)
