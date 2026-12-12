# Tier 2 Result — Docs & GitHub Pages Standardization

## Changes
- `docs/index.html`: Updated canonical/OG/JSON-LD (`name: "qakit-pw"`, `url: "https://nhannguyen0120.github.io/qakit-playwright/"`, 6-pillar & 7-DB description), hero meta strip, `@qakit-pw/mcp` reference, embedded Studio screenshots (`studio-dashboard.png`, `studio-testcase-unified.png`, `studio-locator-builder.png`), comparison table, and `npx qakit-pw` quickstart.
- `docs/ci-github-actions.md` & `docs/quickstart.md`: Replaced remaining `npx qakit` references with `npx qakit-pw`.

## Verification & Cross-Review
- `pnpm.cmd lint`: Passed (86 files, 0 errors/warnings).
- `Select-String "npx qakit\b|@qakit/"`: 0 stale matches across `docs/` and `README.md`.
- Tier 2 `flash` reviewer (`86756397-e49f-47a0-85d7-054d8d4324ff`): Flagged `SoftwareApplication` JSON-LD `url`/`name`/`description` mismatch in `docs/index.html:18-34` -> fixed and re-verified (`PASS`).
