import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  createRuntimeFromConfig,
  defineAction,
  defineDomainPack,
  LocatorBuilder,
  type LogEntry,
  QakitLogger,
  resolveAppiumLocator,
  runTestFile,
} from "@qakit-pw/core";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";

const tempDirs: string[] = [];

afterEach(async () => {
  while (tempDirs.length > 0) {
    await fs.rm(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("Unified Abstraction: DomainPack, Cross-Engine LocatorBuilder & Correlated Logger", () => {
  it("isolates per-app schema caches, filters app capabilities, and merges DomainPack defaultWith at runtime", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-unified-"));
    tempDirs.push(dir);

    const echoAction = defineAction({
      id: "perf.echo",
      scope: "global",
      capability: "perf",
      label: "Echo Perf",
      riskLevel: "active",
      description: "Echoes merged input",
      inputSchema: z.object({
        threshold: z.number().default(100),
        tag: z.string().default("base"),
      }),
      async run(ctx, input) {
        ctx.logger.info("Running perf.echo", { threshold: input.threshold });
        return input;
      },
    });

    const fintechPack = defineDomainPack({
      domain: "fintech",
      appId: "banking",
      defaultWith: {
        "perf.echo": { threshold: 50, tag: "fintech-strict" },
      },
      presets: {
        "perf.echo": {
          "Strict Ledger SLA": { threshold: 25, tag: "ledger" },
        },
      },
    });

    const runtime = createRuntimeFromConfig(
      {
        apps: {
          banking: { baseUrl: "http://127.0.0.1:1", capabilities: ["perf", "api"] },
          marketing: { baseUrl: "http://127.0.0.1:2", capabilities: ["ui"] },
        },
        domainPacks: [fintechPack],
        actions: [echoAction],
      },
      path.join(dir, "qakit.config.ts"),
    );

    // Cache isolation: banking gets fintech defaultWith/presets, marketing does not see perf.echo
    const bankingSchemas = runtime.registry.listSchemasForApp("banking");
    const marketingSchemas = runtime.registry.listSchemasForApp("marketing");
    const bankingEcho = bankingSchemas.find((s) => s.id === "perf.echo");
    expect(bankingEcho?.label).toBe("Echo Perf");
    expect(bankingEcho?.riskLevel).toBe("active");
    expect(bankingEcho?.defaultWith).toEqual({ threshold: 50, tag: "fintech-strict" });
    expect(bankingEcho?.presets?.["Strict Ledger SLA"]).toEqual({ threshold: 25, tag: "ledger" });
    expect(marketingSchemas.some((s) => s.id === "perf.echo")).toBe(false);

    // Runtime execution merges DomainPack defaultWith and emits correlated logs
    const yamlPath = path.join(dir, "echo.yaml");
    await fs.writeFile(
      yamlPath,
      `name: "Domain Default Merge"
app: "banking"
steps:
  - action: "perf.echo"
    with: {}
`,
      "utf8",
    );

    const logs: Array<{ entry: LogEntry; line: string }> = [];
    const logger = new QakitLogger("info", {}, (entry, line) => {
      logs.push({ entry, line });
    });

    const res = await runTestFile(runtime, yamlPath, { logger });
    expect(res.status).toBe("passed");
    expect(res.runId).toBeTruthy();
    expect(res.steps[0]?.capability).toBe("perf");
    expect(res.steps[0]?.output).toEqual({ threshold: 50, tag: "fintech-strict" });

    const stepLog = logs.find((l) => l.entry.message === "Running perf.echo");
    expect(stepLog?.entry.context.runId).toBe(res.runId);
    expect(stepLog?.entry.context.capability).toBe("perf");
    expect(stepLog?.line).toContain(`run:${res.runId?.slice(0, 8)}`);
    expect(stepLog?.line).toContain("cap:perf");
  });

  it("resolves unified LocatorBuilder descriptors to Appium 2 W3C locators safely", () => {
    expect(resolveAppiumLocator(LocatorBuilder.byAccessibilityId("login-btn").build())).toEqual({
      using: "accessibility id",
      value: "login-btn",
    });
    expect(resolveAppiumLocator({ by: "testId", value: "checkout-btn" })).toEqual({
      using: "accessibility id",
      value: "checkout-btn",
    });
    expect(resolveAppiumLocator({ by: "text", value: `Say "Hi" O'Brien`, exact: true })).toEqual({
      using: "xpath",
      value:
        "//*[@text=concat('Say \"Hi\" O', \"'\", 'Brien') or @label=concat('Say \"Hi\" O', \"'\", 'Brien') or @name=concat('Say \"Hi\" O', \"'\", 'Brien')]",
    });
    expect(resolveAppiumLocator("~submit")).toEqual({
      using: "accessibility id",
      value: "submit",
    });
    expect(() => resolveAppiumLocator({ by: "role", value: "button" })).toThrow(
      /only supported on Web/i,
    );
  });
});
