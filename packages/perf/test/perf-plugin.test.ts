import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRuntimeFromConfig, runTestFile } from "@qakit-pw/core";
import { afterEach, describe, expect, it } from "vitest";
import { createPerfActions } from "../src/index.js";

const servers: http.Server[] = [];
const tempDirs: string[] = [];

afterEach(async () => {
  while (servers.length > 0) {
    await new Promise<void>((resolve) => servers.pop()?.close(() => resolve()));
  }
  while (tempDirs.length > 0) {
    await fs.rm(tempDirs.pop()!, { recursive: true, force: true });
  }
});

async function startDemoServer(): Promise<string> {
  const srv = http.createServer((_req, res) => {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end("<!doctype html><html><body><h1>Perf Target</h1></body></html>");
  });
  servers.push(srv);
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
}

describe("@qakit-pw/perf plugin", () => {
  it("measures Playwright webVitals, runs k6Load & lighthouse via injectable runners, and enforces safety caps & target allowlist", async () => {
    const baseUrl = await startDemoServer();
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-perf-test-"));
    tempDirs.push(dir);

    const actions = createPerfActions({
      maxVus: 20,
      maxDurationSec: 30,
      runK6: async (args) => ({
        url: args.url,
        method: args.method,
        vus: args.vus,
        durationSec: args.durationSec,
        requests: 120,
        p95Ms: 42.5,
        avgMs: 18.2,
        errorRate: 0,
      }),
      runLighthouse: async ({ url }) => ({
        url,
        performanceScore: 94,
        lcpMs: 850,
        cls: 0.01,
      }),
    });

    const runtime = createRuntimeFromConfig(
      {
        apps: { web: { baseUrl } },
        actions,
      },
      path.join(dir, "qakit.config.ts"),
    );

    const yamlPath = path.join(dir, "perf.yaml");
    await fs.writeFile(
      yamlPath,
      `name: "Perf Checks"
app: "web"
steps:
  - action: "ui.goto"
    with: { url: "/" }
  - action: "perf.webVitals"
    with: { maxTtfbMs: 5000, maxLoadMs: 10000 }
    saveAs: "vitals"
  - action: "perf.k6Load"
    with: { path: "/", vus: 10, durationSec: 5, maxP95Ms: 100, maxErrorRate: 0.01 }
    saveAs: "load"
  - action: "perf.lighthouse"
    with: { path: "/", minPerformanceScore: 80 }
    saveAs: "lh"
`,
      "utf8",
    );

    const res = await runTestFile(runtime, yamlPath);
    expect(res.status).toBe("passed");
    expect((res.steps[2]?.output as { p95Ms?: number })?.p95Ms).toBe(42.5);
    expect((res.steps[3]?.output as { performanceScore?: number })?.performanceScore).toBe(94);

    // Verify safety cap blocks excessive VUs
    const capYaml = path.join(dir, "perf-cap.yaml");
    await fs.writeFile(
      capYaml,
      `name: "Exceeds VU cap"
app: "web"
steps:
  - action: "perf.k6Load"
    with: { path: "/", vus: 99, durationSec: 5 }
`,
      "utf8",
    );
    const capRes = await runTestFile(runtime, capYaml);
    expect(capRes.status).toBe("failed");
    expect(capRes.steps[0]?.error).toMatch(/safety cap/i);

    // Verify cross-origin SSRF target is blocked
    const ssrfYaml = path.join(dir, "perf-ssrf.yaml");
    await fs.writeFile(
      ssrfYaml,
      `name: "Cross-origin blocked"
app: "web"
steps:
  - action: "perf.k6Load"
    with: { path: "https://evil.example/", vus: 2, durationSec: 2 }
`,
      "utf8",
    );
    const ssrfRes = await runTestFile(runtime, ssrfYaml);
    expect(ssrfRes.status).toBe("failed");
    expect(ssrfRes.steps[0]?.error).toMatch(/outside allowed origin/i);
  });
});
