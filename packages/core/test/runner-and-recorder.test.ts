import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import {
  createRuntimeFromConfig,
  defineAction,
  formatJunitXmlReport,
  parseYamlTestCase,
  runTestFile,
  runTestSuiteFile,
  SessionRecorder,
} from "../src/index.js";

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

async function startMockApiServer(): Promise<string> {
  const srv = http.createServer((req, res) => {
    if (req.url === "/api/orders" && req.method === "POST") {
      res.writeHead(201, { "content-type": "application/json" });
      res.end(JSON.stringify({ id: "ord-101", status: "CREATED" }));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  servers.push(srv);
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const addr = srv.address() as { port: number };
  return `http://127.0.0.1:${addr.port}`;
}

describe("TestRunner, SuiteRunner, ReadOnlySqliteAdapter & SessionRecorder", () => {
  it("runs API + Read-Only DB test with $data, $vars, secret redaction, and JUnit XML", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-runner-"));
    tempDirs.push(dir);
    const baseUrl = await startMockApiServer();

    // Seed a real SQLite DB
    const dbPath = path.join(dir, "app.db");
    const seedDb = new DatabaseSync(dbPath);
    seedDb.exec("CREATE TABLE orders (id TEXT PRIMARY KEY, status TEXT, qty INTEGER)");
    seedDb.exec("INSERT INTO orders (id, status, qty) VALUES ('ord-101', 'CREATED', 2)");
    seedDb.close();

    // Write $data file + YAML test + JSON suite
    await fs.writeFile(
      path.join(dir, "order.data.js"),
      `export default { auth: { token: "secret-tok-123" }, order: { qty: 2 } };\n`,
      "utf8",
    );

    const yamlPath = path.join(dir, "api-db.yaml");
    await fs.writeFile(
      yamlPath,
      `
name: "Create order and verify in DB"
app: "storefront"
data: "./order.data.js"
steps:
  - action: "api.request"
    with:
      method: "POST"
      url: "/api/orders"
      headers:
        Authorization: "Bearer $data.auth.token"
      body:
        qty: "$data.order.qty"
    saveAs: "resp"
  - action: "api.assertStatus"
    with:
      expected: 201
  - action: "api.assertJsonPath"
    with:
      path: "status"
      expected: "CREATED"
  - action: "db.assertRow"
    with:
      sql: "SELECT status, qty FROM orders WHERE id = ?"
      params: ["$vars.resp.body.id"]
      expected:
        status: "CREATED"
        qty: "$data.order.qty"
`,
      "utf8",
    );

    const suitePath = path.join(dir, "smoke.suite.json");
    await fs.writeFile(
      suitePath,
      JSON.stringify({ name: "Core Smoke", tests: ["./api-db.yaml"] }),
      "utf8",
    );

    const runtime = createRuntimeFromConfig(
      {
        apps: {
          storefront: {
            baseUrl,
            db: { type: "sqlite", path: "./app.db" },
          },
        },
        actions: [
          defineAction({
            id: "storefront.noop",
            scope: "storefront",
            description: "Noop storefront action",
            inputSchema: z.object({}),
            async run() {
              return { ok: true };
            },
          }),
        ],
      },
      path.join(dir, "qakit.config.ts"),
    );

    const suiteResult = await runTestSuiteFile(runtime, suitePath, { launchBrowser: false });
    expect(suiteResult.status).toBe("passed");
    expect(suiteResult.passedCount).toBe(1);
    expect(suiteResult.results[0]?.steps).toHaveLength(4);
    // Secret header must be redacted in report
    expect(
      (suiteResult.results[0]?.steps[0]?.input as { headers?: Record<string, string> } | undefined)
        ?.headers?.Authorization,
    ).toBe("[REDACTED]");

    const junit = formatJunitXmlReport(suiteResult);
    expect(junit).toContain('<testsuite name="Core Smoke" tests="1" failures="0"');
  });

  it("blocks destructive SQL even through db.queryOne action", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-sqli-"));
    tempDirs.push(dir);
    const dbPath = path.join(dir, "app.db");
    const seedDb = new DatabaseSync(dbPath);
    seedDb.exec("CREATE TABLE orders (id TEXT)");
    seedDb.close();

    const yamlPath = path.join(dir, "bad-db.yaml");
    await fs.writeFile(
      yamlPath,
      `
name: "Blocked write"
app: "storefront"
steps:
  - action: "db.queryOne"
    with:
      sql: "DROP TABLE orders"
`,
      "utf8",
    );

    const runtime = createRuntimeFromConfig(
      {
        apps: {
          storefront: { baseUrl: "http://127.0.0.1:1", db: { type: "sqlite", path: "./app.db" } },
        },
      },
      path.join(dir, "qakit.config.ts"),
    );

    const result = await runTestFile(runtime, yamlPath, { launchBrowser: false });
    expect(result.status).toBe("failed");
    expect(result.steps[0]?.error).toMatch(/read-only/i);
  });

  it("records verified steps, rejects non-YAML paths, and computes relative data path", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-rec-"));
    tempDirs.push(dir);

    const recorder = new SessionRecorder("storefront", "data/checkout.data.ts");
    recorder.record({
      action: "storefront.login",
      with: { email: "$data.customer.email" },
    });
    recorder.record({
      action: "api.assertStatus",
      with: { expected: 200 },
      saveAs: "statusCheck",
    });

    await expect(
      recorder.saveToFile(dir, "qakit.config.ts", { name: "Overwrite Attempt" }),
    ).rejects.toThrow(/\.yaml or \.yml/i);

    const { filePath, yaml } = await recorder.saveToFile(dir, "tests/recorded.yaml", {
      name: "Recorded Flow",
      tags: ["mcp-recorded"],
    });

    const parsed = parseYamlTestCase(yaml, filePath);
    expect(parsed.name).toBe("Recorded Flow");
    expect(parsed.app).toBe("storefront");
    expect(parsed.data).toBe("../data/checkout.data.ts");
    expect(parsed.steps).toHaveLength(2);
    expect(parsed.steps[1]?.saveAs).toBe("statusCheck");
  });
});
