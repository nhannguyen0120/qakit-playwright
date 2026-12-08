# Security Policy

## Security Architecture

`qakit` is designed for safe local, CI, and AI-agent (MCP) execution:

- **Read-Only Database Guard:** Built-in SQL guard (`assertReadOnlySql`) blocks write/DDL/admin statements, paired with read-only database sessions (`readOnly: true` in SQLite, `BEGIN TRANSACTION READ ONLY` in PostgreSQL, `SET SESSION TRANSACTION READ ONLY` in MySQL).
- **Workspace Path Sandboxing:** All file reads/writes/moves/deletes pass through `resolveSafePath` and `resolveProtectedSafePath`, preventing path traversal and protecting critical config/secret files.
- **Localhost-Only Services:** Studio (`@qakit/studio`) and HTTP MCP (`@qakit/mcp --http`) bind strictly to `127.0.0.1` and enforce `Host`, `Origin`, and `Sec-Fetch-Site` validation against CSRF and DNS rebinding.
- **Secret Redaction:** Sensitive keys (`password`, `secret`, `token`, `api_key`, `authorization`, `cookie`, `credential`) and resolved `$env.*` values are scrubbed from logs, reports, Allure attachments, and MCP outputs.

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public GitHub issue. Instead, report it privately to the maintainers with reproduction steps and impact details so we can investigate and release a fix promptly.
