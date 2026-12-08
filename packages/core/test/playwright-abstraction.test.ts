import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createRuntimeFromConfig, runTestFile } from "../src/index.js";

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

const TEST_PAGE_HTML = `<!doctype html>
<html>
  <head><title>Playwright Core Demo</title></head>
  <body>
    <input id="agree" type="checkbox" />
    <select id="plan">
      <option value="free">Free</option>
      <option value="pro">Pro</option>
    </select>
    <input id="note" value="" />
    <button id="load-mock">Load Mocked API</button>
    <p id="mock-out"></p>
    <span class="tag">one</span>
    <span class="tag">two</span>
    <script>
      document.getElementById('load-mock').onclick = async () => {
        const res = await fetch('/api/mocked');
        const data = await res.json();
        document.getElementById('mock-out').textContent = data.message;
      };
    </script>
  </body>
</html>`;

describe("Full Playwright-native UI, Network, Storage, Tracing & API abstractions", () => {
  it("executes Playwright interactions, web-first assertions, route mocking, cookies, screenshot, tracing, and APIRequestContext", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-pw-full-"));
    tempDirs.push(dir);

    const srv = http.createServer((req, res) => {
      if (req.url === "/") {
        res.writeHead(200, { "content-type": "text/html" });
        res.end(TEST_PAGE_HTML);
        return;
      }
      if (req.url === "/api/ping?env=test") {
        res.writeHead(200, {
          "content-type": "application/json",
          "x-qakit-engine": "playwright",
        });
        res.end(JSON.stringify({ ok: true, env: "test" }));
        return;
      }
      res.writeHead(404);
      res.end();
    });
    servers.push(srv);
    await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
    const baseUrl = `http://127.0.0.1:${(srv.address() as { port: number }).port}`;

    const yamlPath = path.join(dir, "pw-full.yaml");
    await fs.writeFile(
      yamlPath,
      `
name: "Playwright full abstraction smoke"
app: "demo"
steps:
  - action: "ui.startTracing"
    with:
      screenshots: true
      snapshots: true
  - action: "ui.mockRoute"
    with:
      urlPattern: "**/api/mocked"
      status: 200
      body:
        message: "Mocked by Playwright"
  - action: "ui.setCookie"
    with:
      name: "session_mode"
      value: "qa"
  - action: "ui.goto"
    with:
      url: "/"
  - action: "ui.assertTitle"
    with:
      expected: "Playwright Core Demo"
  - action: "ui.check"
    with:
      selector: "#agree"
  - action: "ui.assertChecked"
    with:
      selector: "#agree"
      checked: true
  - action: "ui.selectOption"
    with:
      selector: "#plan"
      value: "pro"
  - action: "ui.assertValue"
    with:
      selector: "#plan"
      expected: "pro"
  - action: "ui.type"
    with:
      selector: "#note"
      text: "hello"
  - action: "ui.assertValue"
    with:
      selector: "#note"
      expected: "hello"
  - action: "ui.assertCount"
    with:
      selector: ".tag"
      expected: 2
  - action: "ui.click"
    with:
      selector: "#load-mock"
  - action: "ui.assertText"
    with:
      selector: "#mock-out"
      expected: "Mocked by Playwright"
      exact: true
  - action: "ui.screenshot"
    with:
      path: "artifacts/page.png"
  - action: "ui.stopTracing"
    with:
      path: "artifacts/trace.zip"
  - action: "api.request"
    with:
      method: "GET"
      url: "/api/ping"
      params:
        env: "test"
  - action: "api.assertStatus"
    with:
      expected: 200
  - action: "api.assertHeader"
    with:
      name: "x-qakit-engine"
      expected: "playwright"
  - action: "api.assertJsonPath"
    with:
      path: "env"
      expected: "test"
`,
      "utf8",
    );

    const runtime = createRuntimeFromConfig(
      { apps: { demo: { baseUrl } } },
      path.join(dir, "qakit.config.ts"),
    );

    const result = await runTestFile(runtime, yamlPath);
    expect(result.status).toBe("passed");
    expect(result.steps).toHaveLength(20);

    // Verify screenshot and Playwright trace zip were created inside workspace
    const pngStat = await fs.stat(path.join(dir, "artifacts/page.png"));
    const traceStat = await fs.stat(path.join(dir, "artifacts/trace.zip"));
    expect(pngStat.size).toBeGreaterThan(0);
    expect(traceStat.size).toBeGreaterThan(0);
  }, 20_000);
});
