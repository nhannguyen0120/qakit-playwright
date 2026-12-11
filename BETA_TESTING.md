# Beta Testing Program — Help Shape `qakit`

We are looking for **10–15 QA Engineers, SDETs, QA Leads, and AI-assisted developers** to test `qakit` on real or sample workflows and share honest feedback.

## Who This Is For
- QA / SDET engineers currently using Playwright, Katalon, or Robot Framework
- QA Leads standardizing Web UI, API, and read-only SQL test assets in Git
- Developers using Cursor, Claude Code, Antigravity, or VS Code with MCP
- Software agencies bootstrapping test automation across multiple client projects

## The 3 Beta Tasks (~15 Minutes)
1. **Install & Run the Demo:** Follow [docs/quickstart.md](./docs/quickstart.md) (`pnpm install`, `npx playwright install chromium`, `pnpm build`, `pnpm --filter @qakit/example-multi-app-demo demo`) and open Local Visual Studio (`port 4320`).
2. **Author a YAML Test Case:** Create or edit a multi-case YAML test in Studio Visual Builder (or via Playwright Codegen Recording) and run it with Trace Viewer / Allure 3.
3. **Try Safe MCP Integration (Optional):** Connect `@qakit/mcp` via [docs/mcp-setup.md](./docs/mcp-setup.md) and ask your AI coding agent to inspect DOM (`session_snapshot`) or validate an asset (`validate_asset`) before running the test under your approval.

## Feedback Questions
Open a GitHub Discussion (**Beta Feedback** template) or Issue (`beta-feedback` label) answering:
1. How long did installation and your first passing run take?
2. Which step was confusing or failed?
3. Which feature saved you the most time?
4. What would prevent you from adopting `qakit` on a real project?
5. What tool are you currently using instead?
6. Would you use `qakit` in a production/staging CI pipeline?
7. Would your team consider paid setup, migration, or consulting support?
