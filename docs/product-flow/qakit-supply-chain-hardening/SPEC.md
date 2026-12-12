# QAKit Supply-Chain Hardening Spec (Tier 2)

## Context & Findings
Post-publish scans of `qakit-pw@0.2.0` and `nhannguyen0120/qakit-playwright` reported:
1. **Snyk (`0 C | 3 H | 4 M | 0 L`):**
   - `packages/studio/package.json`, `packages/cli/package.json`, `packages/qakit/package.json` (`1 H, 1 M` each): transitive `adm-zip@0.6.1` pulled by `allure@^3.33.0` (`CVE-2026-144590`, `CVE-2026-116137`; `0.6.1` is latest upstream, `allure@3.34.1` also still pins `0.6.1`).
   - `packages/db-postgres/package.json` (`0 H, 1 M`): transitive `pg-protocol@1.16.1` pulled by `pg@^8.23.1` (`CVE-2026-142201`; both `pg@8.23.1` and `pg-protocol@1.16.1` are latest upstream with no patch published yet).
2. **Socket.dev (`qakit-pw@0.2.0`, 12 high alerts, Vulnerability: 100):**
   - 11x `Socket optimized override available` (`es-define-property`, `es-set-tostringtag`, `function-bind`, `has-tostringtag`, `hasown`, `safer-buffer`, `gopd`, `side-channel`, `object-assign`, `has-symbols`, `safe-buffer`).
   - 1x `Obfuscated code` heuristic on bundled/minified transitive tooling (`playwright-core`, `esbuild`, `allure`).

## Scope & Plan
1. Remove `allure` as a runtime dependency from `packages/studio/package.json` (omitting `peerDependencies` as well so `pnpm` `auto-install-peers` does not re-pull `adm-zip@0.6.1`), resolve `allure` optionally at runtime from Studio or `workspaceRoot`, and return a clear `422` actionable message in `POST /api/reports/allure` when `allure` is not installed locally. This removes `adm-zip@0.6.1` and ~117 transitive packages from `studio`, `cli`, and `qakit-pw`.
2. Add `@socketregistry/*` overrides in `pnpm-workspace.yaml` for the remaining active transitive polyfills present in `pnpm-lock.yaml`.
3. Add a defense-in-depth NUL-byte (`\0` and `%00`) guard in `ReadOnlyPostgresAdapter` (`packages/db-postgres/src/index.ts`) for `CVE-2026-142201` (`pg-protocol@1.16.1`).
4. Verify `pnpm.cmd lint`, `pnpm.cmd build`, `pnpm.cmd test`, and `pnpm.cmd audit --audit-level=moderate`.
