# Frequently Asked Questions (FAQ)

### Does `qakit` cost money for CI execution or parallel workers?
No. `qakit` is licensed under **Apache-2.0**. You can run unlimited local and CI parallel workers across Chromium, Firefox, and WebKit at $0 licensing cost.

### Does `qakit` send test data or credentials to any cloud?
No. `@qakit-pw/studio`, `@qakit-pw/cli`, `@qakit-pw/core`, and `@qakit-pw/mcp` run 100% locally on your machine or self-hosted CI runners.

### Can AI agents modify or delete database records via `@qakit-pw/mcp`?
No. Every DB adapter (SQLite, PostgreSQL, MySQL) and MCP DB tool enforces dual-layer read-only protection: client-side SQL lexical validation (`assertReadOnlySql`) plus database-level read-only transactions.

### Do tests spend LLM tokens during CI runs?
No. AI coding agents use `@qakit-pw/mcp` locally during authoring to inspect DOM snapshots and generate YAML + `$data`. Once committed to Git, CI executes deterministic Playwright runs with zero LLM calls.

### Does `qakit` support native iOS/Android mobile apps?
No. `qakit` focuses strictly on Web UI (including responsive mobile browser viewports), HTTP APIs, and read-only SQL databases. For native iOS/Android binaries, consider Maestro or Appium.
