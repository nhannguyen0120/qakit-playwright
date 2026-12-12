import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createRuntimeFromConfig, defineAction } from "@qakit-pw/core";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { createQakitMcpServer, startQakitMcpHttpServer } from "../src/index.js";

const tempDirs: string[] = [];
const servers: http.Server[] = [];

afterEach(async () => {
  while (servers.length > 0) {
    const srv = servers.pop()!;
    await new Promise<void>((resolve) => srv.close(() => resolve()));
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

function parseToolJson(result: { content: Array<{ type: string; text?: string }> }): unknown {
  const text = result.content[0]?.text ?? "{}";
  return JSON.parse(text);
}

describe("Domain-Aware MCP Server (@qakit-pw/mcp)", () => {
  it("lists scoped actions, executes & records YAML, and replays deterministically", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-mcp-"));
    tempDirs.push(dir);

    const srv = http.createServer((req, res) => {
      if (req.url === "/api/health") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ ok: true, service: "storefront" }));
        return;
      }
      res.writeHead(404);
      res.end();
    });
    servers.push(srv);
    await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
    const baseUrl = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;

    const runtime = createRuntimeFromConfig(
      {
        apps: {
          storefront: { baseUrl, description: "Customer storefront" },
          admin: { baseUrl, description: "Admin portal" },
        },
        actions: [
          defineAction({
            id: "storefront.ping",
            scope: "storefront",
            description: "Check storefront health endpoint",
            inputSchema: z.object({}),
            async run(ctx) {
              const res = await ctx.api.request({ method: "GET", url: "/api/health" });
              return { status: res.status, body: res.body };
            },
          }),
          defineAction({
            id: "admin.onlyAction",
            scope: "admin",
            description: "Admin-only action",
            inputSchema: z.object({}),
            async run() {
              return { admin: true };
            },
          }),
        ],
      },
      path.join(dir, "qakit.config.ts"),
    );

    const { server, sessions } = createQakitMcpServer(runtime);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: "test-client", version: "1.0.0" });

    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    try {
      // 1. list_actions must strictly scope to storefront + global (no admin.onlyAction)
      const listRes = await client.callTool({
        name: "list_actions",
        arguments: { appId: "storefront" },
      });
      const listed = parseToolJson(
        listRes as { content: Array<{ type: string; text?: string }> },
      ) as {
        actions: Array<{ id: string }>;
      };
      const ids = listed.actions.map((a) => a.id);
      expect(ids).toContain("storefront.ping");
      expect(ids).toContain("api.request");
      expect(ids).not.toContain("admin.onlyAction");

      // 2. session_start -> session_exec -> session_save_yaml
      const startRes = parseToolJson(
        (await client.callTool({
          name: "session_start",
          arguments: { appId: "storefront" },
        })) as { content: Array<{ type: string; text?: string }> },
      ) as { sessionId: string };

      await client.callTool({
        name: "session_exec",
        arguments: { sessionId: startRes.sessionId, actionId: "storefront.ping" },
      });
      await client.callTool({
        name: "session_exec",
        arguments: {
          sessionId: startRes.sessionId,
          actionId: "api.assertStatus",
          params: { expected: 200 },
        },
      });

      const saved = parseToolJson(
        (await client.callTool({
          name: "session_save_yaml",
          arguments: {
            sessionId: startRes.sessionId,
            relativePath: "tests/health.yaml",
            name: "MCP Recorded Health Check",
          },
        })) as { content: Array<{ type: string; text?: string }> },
      ) as { stepCount: number; filePath: string };
      expect(saved.stepCount).toBe(2);

      // 3. Deterministic replay via run_test (0 LLM tokens)
      const replay = parseToolJson(
        (await client.callTool({
          name: "run_test",
          arguments: { relativePath: "tests/health.yaml" },
        })) as { content: Array<{ type: string; text?: string }> },
      ) as { status: string; steps: unknown[] };
      expect(replay.status).toBe("passed");
      expect(replay.steps).toHaveLength(2);

      // 4. Parallel MCP sessions with distinct workerIds + list_sessions + session_close
      const [s1, s2] = (await Promise.all([
        client.callTool({ name: "session_start", arguments: { appId: "storefront" } }),
        client.callTool({ name: "session_start", arguments: { appId: "admin" } }),
      ])) as Array<{ content: Array<{ type: string; text?: string }> }>;
      const p1 = parseToolJson(s1) as { sessionId: string; workerId: string };
      const p2 = parseToolJson(s2) as { sessionId: string; workerId: string };
      expect(p1.workerId).not.toBe(p2.workerId);

      const active = parseToolJson(
        (await client.callTool({ name: "list_sessions", arguments: {} })) as {
          content: Array<{ type: string; text?: string }>;
        },
      ) as { sessions: Array<{ sessionId: string }> };
      expect(active.sessions).toHaveLength(2);

      await client.callTool({ name: "session_close", arguments: { sessionId: p1.sessionId } });
      await client.callTool({ name: "session_close", arguments: { sessionId: p2.sessionId } });

      // 5. Full Offline & Refactoring Workflow: create_folder -> append_case -> add_tests_to_suite -> move_or_rename_asset -> run_folder
      await client.callTool({ name: "create_folder", arguments: { relativePath: "tests/smoke" } });
      await client.callTool({
        name: "save_test_asset",
        arguments: {
          relativePath: "tests/health.yaml",
          mode: "append_case",
          caseToAppend: {
            name: "Second Health Case",
            steps: [{ action: "storefront.ping" }],
          },
          addToSuite: "suites/regression.suite.json",
        },
      });

      const moved = parseToolJson(
        (await client.callTool({
          name: "move_or_rename_asset",
          arguments: { fromPath: "tests/health.yaml", toPath: "tests/smoke/health.yaml" },
        })) as { content: Array<{ type: string; text?: string }> },
      ) as { to: string; updatedSuites: string[] };
      expect(moved.to).toBe("tests/smoke/health.yaml");
      expect(moved.updatedSuites).toContain("suites/regression.suite.json");

      const validSuite = parseToolJson(
        (await client.callTool({
          name: "validate_asset",
          arguments: { targetPath: "suites/regression.suite.json" },
        })) as { content: Array<{ type: string; text?: string }> },
      ) as { valid: boolean };
      expect(validSuite.valid).toBe(true);

      const folderRun = parseToolJson(
        (await client.callTool({
          name: "run_folder",
          arguments: { folderPath: "tests/smoke" },
        })) as { content: Array<{ type: string; text?: string }> },
      ) as { status: string; passedCount: number };
      expect(folderRun.status).toBe("passed");
      expect(folderRun.passedCount).toBe(2);

      // 6. MCP Resources & Workflow Prompt
      const resources = await client.listResources();
      expect(resources.resources.map((r) => r.uri)).toContain("qakit://guide");
      const prompts = await client.listPrompts();
      expect(prompts.prompts.map((p) => p.name)).toContain("requirement_to_regression");

      // 7. Offline Localhost Streamable HTTP MCP transport health check
      const httpMcp = await startQakitMcpHttpServer(runtime, { port: 0 });
      try {
        const health = await fetch(`http://127.0.0.1:${httpMcp.port}/health`);
        expect(health.status).toBe(200);
        const body = (await health.json()) as { ok: boolean; endpoint: string };
        expect(body.ok).toBe(true);
        expect(body.endpoint).toBe("/mcp");
      } finally {
        await httpMcp.close();
      }
    } finally {
      await sessions.closeAll();
      await client.close();
      await server.close();
    }
  }, 20_000);
});
