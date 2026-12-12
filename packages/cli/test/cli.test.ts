import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createCliProgram } from "../src/index.js";

const tempDirs: string[] = [];

afterEach(async () => {
  vi.restoreAllMocks();
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe("@qakit-pw/cli commands", () => {
  it("lists scoped actions and validates YAML test cases", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-cli-"));
    tempDirs.push(dir);

    const configPath = path.join(dir, "qakit.config.js");
    await fs.writeFile(
      configPath,
      `export default { apps: { storefront: { baseUrl: "http://127.0.0.1:1" } } };\n`,
      "utf8",
    );

    const yamlPath = path.join(dir, "smoke.yaml");
    await fs.writeFile(
      yamlPath,
      `
name: "Smoke"
app: "storefront"
steps:
  - action: "api.request"
    with:
      method: "GET"
      url: "/health"
`,
      "utf8",
    );

    const logs: string[] = [];
    vi.spyOn(console, "log").mockImplementation((msg: unknown) => {
      logs.push(String(msg));
    });

    await createCliProgram().parseAsync([
      "node",
      "qakit",
      "list-actions",
      "--config",
      configPath,
      "--app",
      "storefront",
    ]);
    expect(logs.some((line) => line.includes("[global] ui.click"))).toBe(true);

    logs.length = 0;
    await createCliProgram().parseAsync([
      "node",
      "qakit",
      "validate",
      yamlPath,
      "--config",
      configPath,
    ]);
    expect(logs[0]).toContain("VALID test:");

    // Verify `qakit init` scaffolds a runnable workspace with schemas & .env.example
    const initDir = path.join(dir, "scaffolded");
    logs.length = 0;
    await createCliProgram().parseAsync(["node", "qakit", "init", "--dir", initDir]);
    expect(logs.some((l) => l.includes("CREATED: qakit.config.ts"))).toBe(true);
    expect(logs.some((l) => l.includes("CREATED: .env.example"))).toBe(true);
    expect(logs.some((l) => l.includes("CREATED: suites/smoke.suite.json"))).toBe(true);

    // Verify `qakit schema` exports JSON schemas for VS Code YAML/Suite autocomplete
    const schemaDir = path.join(dir, "schemas");
    logs.length = 0;
    await createCliProgram().parseAsync(["node", "qakit", "schema", "--dir", schemaDir]);
    expect(logs.some((l) => l.includes("qakit.test.schema.json"))).toBe(true);
    expect(logs.some((l) => l.includes("qakit.suite.schema.json"))).toBe(true);

    // Verify `qakit doctor` checks Node.js, Playwright, and config cleanly
    logs.length = 0;
    await createCliProgram().parseAsync(["node", "qakit", "doctor", "--config", configPath]);
    expect(logs.some((l) => l.includes("[OK] Node.js"))).toBe(true);
    expect(logs.some((l) => l.includes("[OK] Config loaded"))).toBe(true);
  });

  it("runs all test cases in a multi-case YAML asset", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-cli-multi-"));
    tempDirs.push(dir);

    const server = http.createServer((_req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    try {
      const configPath = path.join(dir, "qakit.config.js");
      await fs.writeFile(
        configPath,
        `export default { apps: { storefront: { baseUrl: "http://127.0.0.1:${port}" } } };\n`,
        "utf8",
      );

      const multiYamlPath = path.join(dir, "multi.yaml");
      await fs.writeFile(
        multiYamlPath,
        `name: "Multi Case Asset"
app: "storefront"
cases:
  - name: "Case One"
    steps:
      - action: "api.request"
        with:
          method: "GET"
          url: "/ping"
          expectStatus: 200
  - name: "Case Two"
    steps:
      - action: "api.request"
        with:
          method: "GET"
          url: "/ping"
          expectStatus: 200
`,
        "utf8",
      );

      const logs: string[] = [];
      vi.spyOn(console, "log").mockImplementation((msg: unknown) => {
        logs.push(String(msg));
      });

      await createCliProgram().parseAsync([
        "node",
        "qakit",
        "run",
        multiYamlPath,
        "--config",
        configPath,
        "--report",
        "json",
      ]);

      const parsed = JSON.parse(logs.join("\n")) as {
        status: string;
        passedCount: number;
        failedCount: number;
        results: Array<{ name: string }>;
      };
      expect(parsed.status).toBe("passed");
      expect(parsed.passedCount).toBe(2);
      expect(parsed.failedCount).toBe(0);
      expect(parsed.results.map((r) => r.name)).toEqual([
        "Multi Case Asset › Case One",
        "Multi Case Asset › Case Two",
      ]);

      // Verify --report html --report-file and --allure-results write reports cleanly
      const htmlReportPath = path.join(dir, "reports", "out.html");
      const allureDir = path.join(dir, "allure-results");
      logs.length = 0;
      await createCliProgram().parseAsync([
        "node",
        "qakit",
        "run",
        multiYamlPath,
        "--config",
        configPath,
        "--report",
        "html",
        "--report-file",
        htmlReportPath,
        "--allure-results",
        allureDir,
      ]);
      expect(logs[0]).toContain("REPORT WRITTEN:");
      expect(logs[1]).toContain("ALLURE RESULTS WRITTEN:");
      const htmlContent = await fs.readFile(htmlReportPath, "utf8");
      expect(htmlContent).toContain("<!doctype html>");
      expect(htmlContent).toContain("Multi Case Asset");
      const allureEntries = await fs.readdir(allureDir);
      expect(allureEntries).toContain("categories.json");

      // Verify `qakit add-action` scaffolds a valid TypeScript action
      const actionsDir = path.join(dir, "actions");
      logs.length = 0;
      await createCliProgram().parseAsync([
        "node",
        "qakit",
        "add-action",
        "storefront",
        "checkout",
        "--dir",
        actionsDir,
      ]);
      expect(logs[0]).toContain("CREATED ACTION:");
      const actionSrc = await fs.readFile(
        path.join(actionsDir, "storefront.checkout.action.ts"),
        "utf8",
      );
      expect(actionSrc).toContain('id: "storefront.checkout"');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
