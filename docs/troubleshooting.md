# Troubleshooting

## 1. `Chromium Missing` in Studio Health Strip or `qakit doctor`
Install the Playwright Chromium binary matching the installed Playwright version:
```bash
npx playwright install chromium
```
On Linux CI runners, include OS dependencies:
```bash
npx playwright install --with-deps chromium
```

## 2. PowerShell Execution Policy Error on Windows (`pnpm.ps1 cannot be loaded`)
Invoke `pnpm.cmd` instead of `pnpm` in Windows PowerShell 5.1:
```powershell
pnpm.cmd install
pnpm.cmd build
pnpm.cmd test
```

## 3. `Read-only SQL guard: forbidden write keyword` or `backslash-escaped quote`
`qakit` strictly blocks write/DDL queries (`INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `PRAGMA`, etc.) and backslash-escaped quotes (`\'`) across all adapters.
- Use `SELECT`, `WITH`, or `EXPLAIN` queries only.
- Escape literal single quotes with standard SQL doubling (`'O''Brien'`) or use parameterized queries (`params: [...]`).

## 4. `403 Forbidden: invalid Host or cross-origin request` in Studio
`@qakit-pw/studio` binds strictly to `127.0.0.1` and rejects non-localhost `Host` headers or cross-site requests. Always open Studio at `http://127.0.0.1:<port>` or `http://localhost:<port>`.

## 5. `node:sqlite` Not Found
`qakit` requires **Node.js `>= 22.5.0`**. Check your version with `node -v` and upgrade to Node 22 LTS or newer.
