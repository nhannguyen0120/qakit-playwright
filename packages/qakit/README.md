# qakit-pw

All-in-one CLI + Core + Local Visual Studio + MCP entrypoint for the **qakit** testing platform.

```bash
# Scaffold a new project
npx qakit-pw init my-qa

# Launch Local Visual Studio (auto-discovers qakit.config.ts and opens browser)
npx qakit-pw studio
```

Install optional capabilities only when needed:
- `npm i -D @qakit-pw/mobile` (Appium 2 Android & iOS)
- `npm i -D @qakit-pw/perf` (Core Web Vitals, Grafana k6, Lighthouse)
- `npm i -D @qakit-pw/security` (OWASP Header/Cookie/CORS/Auth/Exposure + Nuclei)
- `npm i -D @qakit-pw/db-postgres` / `@qakit-pw/db-mysql` / `@qakit-pw/db-mssql` / `@qakit-pw/db-oracle` / `@qakit-pw/db-mongodb`
