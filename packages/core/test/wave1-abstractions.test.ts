import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  createRuntimeFromConfig,
  DEFAULT_LIMITS,
  defineConfig,
  ReadOnlySqliteAdapter,
  resolveLimits,
  runTestCase,
  validateLimitsConfig,
} from "../src/index.js";

describe("Wave 1 P0 Abstractions & Safety Limits", () => {
  it("resolves safety limits with hard caps, MCP isolation, and never-unlockable Nuclei tags", () => {
    expect(resolveLimits(undefined, { origin: "cli" })).toEqual(DEFAULT_LIMITS);
    expect(
      resolveLimits({ db: { maxRows: 2000 }, perf: { k6: { maxVus: 200 } } }, { origin: "cli" }).db
        .maxRows,
    ).toBe(2000);
    // MCP origin keeps safe defaults unless allowForMcp is true
    expect(resolveLimits({ db: { maxRows: 2000 } }, { origin: "mcp" }).db.maxRows).toBe(
      DEFAULT_LIMITS.db.maxRows,
    );
    expect(
      resolveLimits({ db: { maxRows: 2000 }, allowForMcp: true }, { origin: "mcp" }).db.maxRows,
    ).toBe(2000);

    expect(() => validateLimitsConfig({ db: { maxRows: 200_000 } })).toThrow(/hard cap/i);
    expect(() => validateLimitsConfig({ security: { nuclei: { allowTags: ["dos"] } } })).toThrow(
      /permanently blocked/i,
    );
  });

  it("skips testCase with skip:true without launching browser and runs db.listTables/describeTable/waitForRow + namedParams", async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-w1-"));
    const dbFile = path.join(tmpDir, "test.sqlite");
    const db = new DatabaseSync(dbFile);
    db.exec(
      "CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT); INSERT INTO items VALUES (1, 'alpha');",
    );
    db.close();

    try {
      const cfgPath = path.join(tmpDir, "qakit.config.ts");
      const cfg = defineConfig({
        apps: {
          app: {
            baseUrl: "http://127.0.0.1:1",
            db: { type: "sqlite", path: "test.sqlite" },
          },
        },
      });
      const runtime = createRuntimeFromConfig(cfg, cfgPath);

      const skippedRes = await runTestCase(
        runtime,
        {
          name: "Skipped case",
          app: "app",
          skip: true,
          steps: [{ action: "ui.goto", with: { url: "/" } }],
        },
        path.join(tmpDir, "skip.yaml"),
      );
      expect(skippedRes.status).toBe("skipped");
      expect(skippedRes.steps).toEqual([]);

      const dbRes = await runTestCase(
        runtime,
        {
          name: "DB P0 introspection + waitForRow",
          app: "app",
          steps: [
            { action: "db.listTables", with: {}, saveAs: "tbls" },
            { action: "db.describeTable", with: { table: "items" }, saveAs: "desc" },
            {
              action: "db.waitForRow",
              with: {
                sql: "SELECT id, name FROM items WHERE id = :id",
                namedParams: { id: 1 },
                expected: { name: "alpha" },
                timeoutMs: 1000,
              },
            },
          ],
        },
        path.join(tmpDir, "db.yaml"),
      );
      expect(dbRes.status).toBe("passed");
      expect((dbRes.steps[0]?.output as { tables?: string[] } | undefined)?.tables).toContain(
        "items",
      );
      expect(
        (dbRes.steps[1]?.output as { columns?: Array<{ name: string }> } | undefined)?.columns?.map(
          (c) => c.name,
        ),
      ).toContain("name");

      const adapter = new ReadOnlySqliteAdapter(dbFile);
      const row = await adapter.queryOne("SELECT name FROM items WHERE id = :id", { id: 1 });
      expect(row?.name).toBe("alpha");
      await adapter.close();
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
