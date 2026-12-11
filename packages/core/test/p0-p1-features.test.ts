import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createRuntimeFromConfig,
  parseShardSpec,
  type RunEvent,
  runTestFile,
  runTestSuiteFile,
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

const INTERACTIVE_HTML = `<!doctype html>
<html>
  <head><title>P0/P1 Feature Page</title></head>
  <body>
    <button id="dialog-btn">Open Confirm</button>
    <p id="dialog-result"></p>
    <a id="popup-link" href="/popup" target="_blank">Open Popup</a>
    <a id="dl-link" href="/download" download="report.txt">Download Report</a>
    <script>
      document.getElementById('dialog-btn').onclick = () => {
        const ok = window.confirm('Proceed?');
        document.getElementById('dialog-result').textContent = ok ? 'Accepted' : 'Dismissed';
      };
    </script>
  </body>
</html>`;

async function startServer(): Promise<string> {
  const srv = http.createServer((req, res) => {
    if (req.url === "/") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(INTERACTIVE_HTML);
      return;
    }
    if (req.url === "/popup") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end("<html><head><title>Popup Tab</title></head><body>Hi Popup</body></html>");
      return;
    }
    if (req.url === "/download") {
      res.writeHead(200, {
        "content-type": "text/plain",
        "content-disposition": 'attachment; filename="report.txt"',
      });
      res.end("QAKIT-REPORT-OK");
      return;
    }
    if (req.url === "/api/cleanup") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ cleaned: true }));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  servers.push(srv);
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
}

describe("P0 & P1 Core Features", () => {
  it("supports dialog, popup tab, file download, and multi-env ($env.*) overrides", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-p1-"));
    tempDirs.push(dir);
    const baseUrl = await startServer();

    const yamlPath = path.join(dir, "interactive.yaml");
    await fs.writeFile(
      yamlPath,
      `
name: "Dialog, Popup & Download"
app: "portal"
tags: ["smoke", "p1"]
steps:
  - action: "ui.goto"
    with:
      url: "/"
  - action: "ui.handleDialog"
    with:
      action: "accept"
  - action: "ui.click"
    with:
      selector: "#dialog-btn"
  - action: "ui.assertText"
    with:
      selector: "#dialog-result"
      expected: "$env.EXPECTED_DIALOG"
  - action: "ui.waitForPopup"
    with:
      selector: "#popup-link"
    saveAs: "popup"
  - action: "ui.downloadFile"
    with:
      selector: "#dl-link"
      savePath: "downloads/report.txt"
    saveAs: "dl"
`,
      "utf8",
    );

    const runtime = createRuntimeFromConfig(
      {
        apps: {
          portal: {
            baseUrl: "http://127.0.0.1:1",
            context: { ignoreHTTPSErrors: true, viewport: { width: 1280, height: 720 } },
          },
        },
        environments: {
          staging: {
            env: { EXPECTED_DIALOG: "Accepted" },
            apps: { portal: { baseUrl } },
          },
        },
      },
      path.join(dir, "qakit.config.ts"),
    );

    const result = await runTestFile(runtime, yamlPath, { env: "staging" });
    expect(result.status).toBe("passed");
    expect(result.steps).toHaveLength(6);
    expect((result.steps[4]?.output as { title?: string })?.title).toBe("Popup Tab");

    const downloaded = await fs.readFile(path.join(dir, "downloads/report.txt"), "utf8");
    expect(downloaded).toBe("QAKIT-REPORT-OK");
  }, 20_000);

  it("captures screenshot + trace on failure, runs guaranteed afterSteps teardown, and emits live RunEvents", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-p0-"));
    tempDirs.push(dir);
    const baseUrl = await startServer();

    const yamlPath = path.join(dir, "fail-with-teardown.yaml");
    await fs.writeFile(
      yamlPath,
      `
name: "Fail with artifacts and teardown"
app: "portal"
steps:
  - action: "ui.goto"
    with:
      url: "/"
  - action: "ui.assertVisible"
    with:
      selector: "#does-not-exist"
      timeoutMs: 200
afterSteps:
  - action: "api.request"
    with:
      method: "GET"
      url: "/api/cleanup"
  - action: "api.assertStatus"
    with:
      expected: 200
`,
      "utf8",
    );

    const events: RunEvent[] = [];
    const runtime = createRuntimeFromConfig(
      { apps: { portal: { baseUrl } } },
      path.join(dir, "qakit.config.ts"),
    );

    const result = await runTestFile(runtime, yamlPath, {
      screenshotOnFailure: true,
      trace: "retain-on-failure",
      onEvent: (e) => events.push(e),
    });

    expect(result.status).toBe("failed");
    expect(result.afterSteps).toHaveLength(2);
    expect(result.afterSteps?.every((s) => s.status === "passed")).toBe(true);
    expect(result.artifacts?.screenshotPath).toBeTruthy();
    expect(result.artifacts?.tracePath).toBeTruthy();

    const pngStat = await fs.stat(result.artifacts!.screenshotPath!);
    const traceStat = await fs.stat(result.artifacts!.tracePath!);
    expect(pngStat.size).toBeGreaterThan(0);
    expect(traceStat.size).toBeGreaterThan(0);

    expect(events.map((e) => e.type)).toContain("test:start");
    expect(events.map((e) => e.type)).toContain("step:start");
    expect(events.map((e) => e.type)).toContain("step:end");
    expect(events.map((e) => e.type)).toContain("test:end");
  });

  it("filters suites by tags/excludeTags, shards deterministically, and reuses worker browser", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-shard-"));
    tempDirs.push(dir);
    const baseUrl = await startServer();

    const specs = [
      { file: "a.yaml", tags: ["smoke"] },
      { file: "b.yaml", tags: ["smoke"] },
      { file: "c.yaml", tags: ["smoke", "slow"] },
    ];
    for (const s of specs) {
      await fs.writeFile(
        path.join(dir, s.file),
        `
name: "Test ${s.file}"
app: "portal"
tags: ${JSON.stringify(s.tags)}
steps:
  - action: "ui.goto"
    with:
      url: "/"
  - action: "ui.assertTitle"
    with:
      expected: "P0/P1 Feature Page"
`,
        "utf8",
      );
    }

    const suitePath = path.join(dir, "suite.json");
    await fs.writeFile(
      suitePath,
      JSON.stringify({
        name: "Sharded Suite",
        workers: 2,
        tests: ["./a.yaml", "./b.yaml", "./c.yaml"],
      }),
      "utf8",
    );

    const runtime = createRuntimeFromConfig(
      { apps: { portal: { baseUrl } } },
      path.join(dir, "qakit.config.ts"),
    );

    // Exclude "slow" -> leaves a.yaml, b.yaml; shard 1/2 -> runs only a.yaml
    const res = await runTestSuiteFile(runtime, suitePath, {
      tags: ["smoke"],
      excludeTags: ["slow"],
      shard: parseShardSpec("1/2"),
    });
    expect(res.status).toBe("passed");
    expect(res.results.map((r) => r.name)).toEqual(["Test a.yaml"]);

    // Run both a.yaml & b.yaml on 1 worker reusing a single Browser process
    const resReuse = await runTestSuiteFile(runtime, suitePath, {
      workers: 1,
      excludeTags: ["slow"],
      reuseWorkerBrowser: true,
    });
    expect(resReuse.status).toBe("passed");
    expect(resReuse.results).toHaveLength(2);
  });
});
