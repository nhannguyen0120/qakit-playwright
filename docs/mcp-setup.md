# MCP Setup Guide — Connect AI Coding Agents to `qakit`

`@qakit-pw/mcp` exposes **26 domain-scoped QA tools**, **3 resources** (`qakit://guide`, YAML Test Case JSON Schema, JSON Suite Schema), and the `requirement_to_regression` workflow prompt over **Stdio** or **Localhost Streamable HTTP**.

AI agents explore your staging app locally and author deterministic YAML + `$data` files; your CI pipeline then executes standard Playwright tests at **$0 LLM token cost**.

---

## Option A — Stdio Transport (Recommended for Cursor, Claude Code, Antigravity, VS Code)

Add the following entry to your MCP client configuration (replace `/path/to/qakit.config.ts` with your workspace config):

```json
{
  "mcpServers": {
    "qakit": {
      "command": "node",
      "args": [
        "packages/cli/dist/index.js",
        "mcp",
        "--config",
        "/path/to/qakit.config.ts"
      ]
    }
  }
}
```

*(You can also copy the exact absolute-path config in 1 click from Studio → **Config & MCP**.)*

---

## Option B — Offline Localhost Streamable HTTP Transport

Start the MCP HTTP server locally (binds strictly to `127.0.0.1`):

```bash
node packages/cli/dist/index.js mcp --http --port 4330 --config examples/multi-app-demo/qakit.config.ts
```

- **MCP Endpoint:** `http://127.0.0.1:4330/mcp`
- **Health Check:** `GET http://127.0.0.1:4330/health`

---

## Recommended Safe Agent Workflow (Human-in-the-Loop)

Prompt your AI coding agent:

> *"Read `qakit://guide`, then call `list_apps`, `list_actions`, and `list_assets`. Explore the feature using `session_start` -> `session_snapshot` -> `session_exec`, save a clean multi-case YAML asset + `$data` file with `session_save_yaml`, add it to the regression suite, and verify with `run_test`."*

### Built-In Safety Guardrails
- **Read-Only DB Enforcement:** `db_list_tables` and `db_query` pass through `assertReadOnlySql()` + DB-level read-only transactions (`INSERT`/`UPDATE`/`DELETE`/`DDL` and `\'` escapes are blocked).
- **Workspace Path Guard:** Agents cannot write outside `workspaceRoot` or overwrite `.git`, `node_modules`, `.qakit`, `.env`, or `qakit.config.ts`.
- **Automatic Secret Redaction:** Credentials and `$env.*` values are scrubbed before returning tool responses.
