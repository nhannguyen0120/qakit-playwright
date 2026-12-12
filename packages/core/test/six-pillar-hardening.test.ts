import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  createRuntimeFromConfig,
  defineAction,
  defineConfig,
  formatHtmlReport,
  formatSarifReport,
  runTestAssetFile,
  writeAllureResults,
} from "../src/index.js";

describe("6-Pillar Hardening, Multi-DB Assertions & Unified Reporting", () => {
  it("runs db.assertCount/assertNoRows/matchers, continueOnError, attachScreenshot, HTML & SARIF reports", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-6pillar-"));
    try {
      const dbPath = path.join(tmpDir, "test.db");
      const sqlite = new DatabaseSync(dbPath);
      sqlite.exec("CREATE TABLE orders (id INTEGER PRIMARY KEY, item TEXT, qty INTEGER);");
      sqlite.exec("INSERT INTO orders (item, qty) VALUES ('Keyboard', 2), ('Monitor', 3);");
      sqlite.close();

      let retryAttempts = 0;
      const customActions = [
        defineAction({
          id: "test.emitSecurityAndShot",
          scope: "demo",
          capability: "security",
          description: "Emit a test security finding and PNG screenshot attachment",
          inputSchema: z.object({}),
          async run(ctx) {
            await ctx.attachScreenshot?.("sample", Buffer.from("PNGDATA"));
            ctx.setStepReport?.({
              kind: "security",
              summary: "1 medium finding",
              metrics: { findings: 1 },
              findings: [
                {
                  ruleId: "SEC-TEST-01",
                  severity: "medium",
                  title: "Sample CSP warning",
                  target: "http://127.0.0.1:4310/",
                },
              ],
            });
            return { ok: true };
          },
        }),
        defineAction({
          id: "test.flakyOnce",
          scope: "demo",
          description: "Fails first attempt, passes second",
          inputSchema: z.object({}),
          async run() {
            retryAttempts++;
            if (retryAttempts === 1) throw new Error("Transient flake");
            return { attempt: retryAttempts };
          },
        }),
        defineAction({
          id: "test.softFail",
          scope: "demo",
          description: "Always fails for continueOnError test",
          inputSchema: z.object({}),
          async run() {
            throw new Error("Soft failure");
          },
        }),
      ];

      const cfg = defineConfig({
        workspaceRoot: tmpDir,
        apps: {
          demo: {
            baseUrl: "http://127.0.0.1:4310",
            db: { type: "sqlite", path: "./test.db" },
          },
        },
        actions: customActions,
      });

      const runtime = await createRuntimeFromConfig(cfg, path.join(tmpDir, "qakit.config.ts"));
      const yamlPath = path.join(tmpDir, "flow.yaml");
      await fs.writeFile(
        yamlPath,
        [
          'name: "6-Pillar Unified Flow"',
          'app: "demo"',
          "steps:",
          '  - action: "db.assertCount"',
          '    with: { sql: "SELECT * FROM orders", exact: 2 }',
          '  - action: "db.assertNoRows"',
          '    with: { sql: "SELECT * FROM orders WHERE qty > 10" }',
          '  - action: "db.assertRow"',
          '    with: { sql: "SELECT item, qty FROM orders WHERE id = 1", expected: { item: { contains: "Key" }, qty: { gte: 2 } } }',
          '  - action: "test.flakyOnce"',
          "    retry: 1",
          "    retryDelayMs: 10",
          '  - action: "test.emitSecurityAndShot"',
          '  - action: "test.softFail"',
          "    continueOnError: true",
          '  - action: "db.queryOne"',
          '    with: { sql: "SELECT COUNT(*) AS cnt FROM orders" }',
        ].join("\n"),
      );

      const [res] = await runTestAssetFile(runtime, yamlPath, {
        artifactsDir: path.join(tmpDir, "artifacts"),
      });

      expect(res?.status).toBe("failed"); // softFail failed
      expect(res?.steps.length).toBe(7); // continued past softFail to final db.queryOne!
      expect(res?.steps[3]?.status).toBe("passed"); // flakyOnce succeeded on retry
      expect(res?.steps[4]?.screenshotPath).toBeTruthy();
      expect(res?.steps[4]?.report?.kind).toBe("security");
      expect(res?.steps[6]?.status).toBe("passed");

      const html = formatHtmlReport(res!);
      expect(html).toContain("SEC-TEST-01");
      expect(html).toContain("SECURITY Telemetry");

      const sarif = JSON.parse(formatSarifReport(res!));
      expect(sarif.version).toBe("2.1.0");
      expect(sarif.runs[0].results[0].ruleId).toBe("SEC-TEST-01");

      const allure = await writeAllureResults(res!, path.join(tmpDir, "allure"));
      expect(allure.resultCount).toBe(1);
      expect(allure.attachmentCount).toBeGreaterThanOrEqual(2);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
