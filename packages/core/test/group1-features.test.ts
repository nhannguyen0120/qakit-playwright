import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { defineAction } from "../src/actions/define-action.js";
import { createRuntimeFromConfig, defineConfig } from "../src/config.js";
import { writeAllureResults } from "../src/runner/allure.js";
import { formatHtmlReport } from "../src/runner/reporter.js";
import { runTestSuiteFile } from "../src/runner/suite-runner.js";
import { runTestAssetFile } from "../src/runner/test-runner.js";

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    await fs.rm(dir, { recursive: true, force: true });
  }
});

describe("Group 1 Core Features (beforeSteps, forEach data-driven, suite setup, HTML report)", () => {
  it("runs beforeSteps, expands forEach rows ($row/$rowIndex), runs suite setup once, and formats HTML report", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-g1-"));
    tempDirs.push(dir);

    const server = http.createServer((req, res) => {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ url: req.url, ok: true }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    try {
      const logTrace: string[] = [];
      const recordAction = defineAction({
        id: "demo.record",
        scope: "demo",
        description: "Records an event label",
        inputSchema: z.object({ label: z.string() }),
        async run(_ctx, input) {
          logTrace.push(input.label);
          return { recorded: input.label };
        },
      });

      const cfg = defineConfig({
        workspaceRoot: dir,
        apps: {
          demo: { baseUrl: `http://127.0.0.1:${port}` },
        },
        actions: [recordAction],
      });
      const runtime = createRuntimeFromConfig(cfg, path.join(dir, "qakit.config.ts"));

      // Data file with rows for forEach
      await fs.writeFile(
        path.join(dir, "users.data.ts"),
        `export default () => ({
  users: [
    { name: "admin", role: "ADMIN" },
    { name: "guest", role: "GUEST" },
  ],
});\n`,
        "utf8",
      );

      // Setup YAML (runs once before suite workers)
      await fs.writeFile(
        path.join(dir, "setup.yaml"),
        `name: "Auth Setup"
app: "demo"
steps:
  - action: "demo.record"
    with:
      label: "suite-setup-once"
`,
        "utf8",
      );

      // Multi-case YAML with beforeSteps, forEach, and afterSteps
      const testYamlPath = path.join(dir, "matrix.yaml");
      await fs.writeFile(
        testYamlPath,
        `name: "Role Matrix"
app: "demo"
data: "./users.data.ts"
beforeSteps:
  - action: "demo.record"
    with:
      label: "before-$rowIndex"
afterSteps:
  - action: "demo.record"
    with:
      label: "after-$row.role"
cases:
  - name: "Verify Role"
    forEach: "$data.users"
    steps:
      - action: "demo.record"
        with:
          label: "main-$row.name-$row.role"
      - action: "api.request"
        with:
          method: "GET"
          url: "/users/$row.name"
          expectStatus: 200
`,
        "utf8",
      );

      // 1. Direct runTestAssetFile expands both forEach rows + beforeSteps + afterSteps
      const assetResults = await runTestAssetFile(runtime, testYamlPath, { launchBrowser: false });
      expect(assetResults).toHaveLength(2);
      expect(assetResults.map((r) => r.name)).toEqual([
        "Role Matrix › Verify Role [admin]",
        "Role Matrix › Verify Role [guest]",
      ]);
      expect(assetResults[0]?.beforeSteps).toHaveLength(1);
      expect(assetResults[0]?.afterSteps).toHaveLength(1);
      expect(logTrace).toEqual([
        "before-0",
        "main-admin-ADMIN",
        "after-ADMIN",
        "before-1",
        "main-guest-GUEST",
        "after-GUEST",
      ]);

      // 2. Suite with `setup` executes setup once before workers
      logTrace.length = 0;
      const suitePath = path.join(dir, "matrix.suite.json");
      await fs.writeFile(
        suitePath,
        JSON.stringify({
          name: "Matrix <Suite>",
          setup: "./setup.yaml",
          tests: ["./matrix.yaml"],
          workers: 2,
        }),
        "utf8",
      );

      const suiteRes = await runTestSuiteFile(runtime, suitePath, { launchBrowser: false });
      expect(suiteRes.status).toBe("passed");
      expect(suiteRes.passedCount).toBe(2);
      expect(logTrace[0]).toBe("suite-setup-once");
      expect(logTrace.filter((x) => x === "suite-setup-once")).toHaveLength(1);

      // 3. Self-contained Allure-grade HTML report (4 tabs: Overview, Suites, Timeline Gantt, Categories + base64 screenshots)
      const html = formatHtmlReport(suiteRes);
      expect(html).toContain("<!doctype html>");
      expect(html).toContain("Matrix &lt;Suite&gt;");
      expect(html).toContain("100%");
      expect(html).toContain("BEFORE PASS");
      expect(html).toContain("AFTER PASS");
      expect(html).toContain("Timeline (Gantt)");
      expect(html).toContain("gantt-bar");
      expect(suiteRes.results[0]?.startedAt).toBeTypeOf("number");
      expect(suiteRes.results[0]?.steps[0]?.startedAt).toBeTypeOf("number");

      // Verify inline base64 screenshot embedding in formatHtmlReport
      const fakePng = path.join(dir, "step-shot.png");
      await fs.writeFile(fakePng, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
      const htmlWithShot = formatHtmlReport({
        ...suiteRes.results[0]!,
        steps: [{ ...suiteRes.results[0]!.steps[0]!, screenshotPath: fakePng }],
      });
      expect(htmlWithShot).toContain("data:image/png;base64,");

      // 4. Official allure-js-commons writer generates result JSONs, attachments, categories, env, and cleans when clean:true
      const allureDir = path.join(dir, "allure-results");
      await fs.mkdir(allureDir, { recursive: true });
      await fs.writeFile(path.join(allureDir, "stale-old-result.json"), "{}", "utf8");
      const allureSummary = await writeAllureResults(suiteRes, allureDir, {
        envName: "staging\nINJECTED=1",
        clean: true,
      });
      expect(allureSummary.resultCount).toBe(2);
      expect(allureSummary.attachmentCount).toBeGreaterThan(0);
      const allureFiles = await fs.readdir(allureDir);
      expect(allureFiles).not.toContain("stale-old-result.json");
      expect(allureFiles).toContain("categories.json");
      expect(allureFiles).toContain("environment.properties");
      const envPropsText = await fs.readFile(
        path.join(allureDir, "environment.properties"),
        "utf8",
      );
      expect(envPropsText).not.toContain("\nINJECTED=1");
      const firstResult = JSON.parse(
        await fs.readFile(path.join(allureDir, allureSummary.resultFiles[0]!), "utf8"),
      ) as { status: string; steps: Array<{ name: string }> };
      expect(firstResult.status).toBe("passed");
      expect(firstResult.steps.some((s) => s.name.startsWith("[BEFORE]"))).toBe(true);
      expect(firstResult.steps.some((s) => s.name.startsWith("[AFTER]"))).toBe(true);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
