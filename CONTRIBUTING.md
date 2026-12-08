# Contributing to qakit

Thank you for your interest in contributing to **qakit**!

## Development Setup

1. Ensure you have **Node.js >= 22.5.0** and **pnpm >= 10**.
2. Clone the repository and install dependencies:
   ```bash
   pnpm install
   npx playwright install chromium
   ```
3. Run the full quality gate locally before opening a pull request:
   ```bash
   pnpm lint
   pnpm build
   pnpm test
   pnpm --filter @qakit/example-multi-app-demo demo
   pnpm audit --audit-level=moderate
   ```

## Architecture & Coding Standards

- Respect the strict 3-layer separation defined in `AGENTS.md`:
  - `@qakit/core` (headless Playwright-native engine, zero frontend dependency)
  - `@qakit/studio` (local web UI communicating via HTTP/SSE bridge only)
  - `test-asset` (declarative YAML tests, JSON suites, `$data` modules)
- Keep all browser & HTTP automation Playwright-native (`Page`, `Locator`, `BrowserContext`, `APIRequestContext`, `tracing`).
- Enforce read-only database defaults and workspace path sandboxing (`resolveSafePath`).
- Use **Conventional Commits** (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`).
- Ensure Biome (`pnpm lint`) passes with **0 errors and 0 warnings**.

## License

By contributing, you agree that your contributions will be licensed under the **Apache License 2.0**.
