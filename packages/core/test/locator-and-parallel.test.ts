import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  createRuntimeFromConfig,
  LocatorBuilder,
  type LogEntry,
  QakitError,
  QakitLogger,
  runTestFile,
  runTestSuiteFile,
  wrapError,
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

const LOCATOR_HTML = `<!doctype html>
<html>
  <body>
    <label for="email-input">Work Email</label>
    <input id="email-input" placeholder="you@company.com" />
    <img alt="Company Logo" src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" />
    <span title="Help Tooltip">?</span>
    <div data-testid="badge">VIP</div>
    <ul id="rows">
      <li class="row"><span>Order A</span><button class="act">Approve</button></li>
      <li class="row"><span>Order B</span><button class="act">Approve</button></li>
    </ul>
    <p id="picked"></p>
    <iframe id="child-frame" src="/frame"></iframe>
    <script>
      document.querySelectorAll('.row').forEach((row) => {
        row.querySelector('.act').onclick = () => {
          document.getElementById('picked').textContent = row.querySelector('span').textContent;
        };
      });
    </script>
  </body>
</html>`;

const FRAME_HTML = `<!doctype html>
<html>
  <body>
    <button id="frame-btn">Inside Frame</button>
    <p id="frame-msg"></p>
    <script>
      document.getElementById('frame-btn').onclick = () => {
        document.getElementById('frame-msg').textContent = 'Frame Clicked';
      };
    </script>
  </body>
</html>`;

async function startTestServer(): Promise<string> {
  const srv = http.createServer((req, res) => {
    if (req.url === "/locators") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(LOCATOR_HTML);
      return;
    }
    if (req.url === "/frame") {
      res.writeHead(200, { "content-type": "text/html" });
      res.end(FRAME_HTML);
      return;
    }
    if (req.url?.startsWith("/api/echo/")) {
      const id = req.url.split("/").pop();
      setTimeout(() => {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ id }));
      }, 60);
      return;
    }
    res.writeHead(404);
    res.end();
  });
  servers.push(srv);
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
}

describe("LocatorBuilder, QakitError/Logger, and Parallel WorkerPool", () => {
  it("supports all Playwright locator strategies (role, label, placeholder, text, altText, title, testId, css, xpath, frame, filter, chain)", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-loc-"));
    tempDirs.push(dir);
    const baseUrl = await startTestServer();

    // Also verify fluent LocatorBuilder serialization
    const chained = LocatorBuilder.byCss(".row")
      .filter({ hasText: "Order B" })
      .chain(LocatorBuilder.byRole("button", { name: "Approve" }))
      .build();
    expect(chained.by).toBe("css");
    expect(chained.chain?.by).toBe("role");

    const yamlPath = path.join(dir, "locators.yaml");
    await fs.writeFile(
      yamlPath,
      `
name: "All Playwright locator strategies"
app: "demo"
steps:
  - action: "ui.goto"
    with:
      url: "/locators"
  - action: "ui.fill"
    with:
      selector:
        by: "label"
        value: "Work Email"
      value: "qa@example.com"
  - action: "ui.assertValue"
    with:
      selector:
        by: "placeholder"
        value: "you@company.com"
      expected: "qa@example.com"
  - action: "ui.assertVisible"
    with:
      selector:
        by: "altText"
        value: "Company Logo"
  - action: "ui.assertVisible"
    with:
      selector:
        by: "title"
        value: "Help Tooltip"
  - action: "ui.assertText"
    with:
      selector:
        by: "testId"
        value: "badge"
      expected: "VIP"
  - action: "ui.assertCount"
    with:
      selector:
        by: "xpath"
        value: "//li[@class='row']"
      expected: 2
  - action: "ui.click"
    with:
      selector:
        by: "css"
        value: ".row"
        hasText: "Order B"
        chain:
          by: "role"
          value: "button"
          name: "Approve"
  - action: "ui.assertText"
    with:
      selector:
        by: "css"
        value: "#picked"
      expected: "Order B"
  - action: "ui.click"
    with:
      selector:
        by: "css"
        value: "body"
        frame: "#child-frame"
        has:
          by: "role"
          value: "button"
          name: "Inside Frame"
        chain:
          by: "role"
          value: "button"
          name: "Inside Frame"
  - action: "ui.assertText"
    with:
      selector:
        by: "text"
        value: "Frame Clicked"
        frame: "#child-frame"
      expected: "Frame Clicked"
`,
      "utf8",
    );

    const runtime = createRuntimeFromConfig(
      { apps: { demo: { baseUrl } } },
      path.join(dir, "qakit.config.ts"),
    );

    const result = await runTestFile(runtime, yamlPath);
    expect(result.status).toBe("passed");
    expect(result.steps).toHaveLength(11);
  }, 20_000);

  it("emits rich QakitError diagnostics and redacted structured logs on failure", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-err-"));
    tempDirs.push(dir);
    const baseUrl = await startTestServer();

    const yamlPath = path.join(dir, "fail.yaml");
    await fs.writeFile(
      yamlPath,
      `
name: "Failing locator diagnostic"
app: "demo"
steps:
  - action: "ui.goto"
    with:
      url: "/locators"
  - action: "ui.assertVisible"
    with:
      selector:
        by: "testId"
        value: "non-existent-element"
      timeoutMs: 250
`,
      "utf8",
    );

    const entries: LogEntry[] = [];
    const logger = new QakitLogger("debug", {}, (entry) => entries.push(entry));
    const runtime = createRuntimeFromConfig(
      { apps: { demo: { baseUrl } } },
      path.join(dir, "qakit.config.ts"),
    );

    const result = await runTestFile(runtime, yamlPath, {
      workerId: "worker-7",
      logger,
    });

    expect(result.status).toBe("failed");
    expect(result.workerId).toBe("worker-7");
    expect(result.steps[1]?.errorCode).toBe("UI_ACTION_ERROR");
    expect(result.steps[1]?.error).toContain("worker-7");
    expect(result.steps[1]?.error).toContain("step=#2");
    expect(result.steps[1]?.error).toContain('testId("non-existent-element")');
    expect(result.steps[1]?.error).toContain("Hint:");
    expect(entries.some((e) => e.context.workerId === "worker-7" && e.level === "error")).toBe(
      true,
    );

    // Ensure wrapError never double-wraps [CODE] or Hint:
    const baseErr = new QakitError({
      code: "SECURITY_ERROR",
      message: "Forbidden path",
      hint: "Use workspace-relative path.",
    });
    const rewrapped = wrapError(baseErr, {
      code: "UI_ACTION_ERROR",
      filePath: "tests/a.yaml",
      stepIndex: 0,
    });
    expect(rewrapped.message.match(/\[SECURITY_ERROR\]/g)).toHaveLength(1);
    expect(rewrapped.message.match(/Hint:/g)).toHaveLength(1);
    expect(rewrapped.message).toContain("Forbidden path");
  });

  it("runs a JSON suite in parallel across isolated workers and preserves deterministic result order", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-par-"));
    tempDirs.push(dir);
    const baseUrl = await startTestServer();

    for (const id of ["t1", "t2", "t3"]) {
      await fs.writeFile(
        path.join(dir, `${id}.yaml`),
        `
name: "Parallel ${id}"
app: "demo"
steps:
  - action: "api.request"
    with:
      method: "GET"
      url: "/api/echo/${id}"
  - action: "api.assertJsonPath"
    with:
      path: "id"
      expected: "${id}"
`,
        "utf8",
      );
    }

    const suitePath = path.join(dir, "parallel.suite.json");
    await fs.writeFile(
      suitePath,
      JSON.stringify({
        name: "Parallel API Suite",
        workers: 3,
        tests: ["./t1.yaml", "./t2.yaml", "./t3.yaml"],
      }),
      "utf8",
    );

    const runtime = createRuntimeFromConfig(
      { apps: { demo: { baseUrl } } },
      path.join(dir, "qakit.config.ts"),
    );

    const suiteResult = await runTestSuiteFile(runtime, suitePath);
    expect(suiteResult.status).toBe("passed");
    expect(suiteResult.workers).toBe(3);
    expect(suiteResult.passedCount).toBe(3);
    // Deterministic result order preserved
    expect(suiteResult.results.map((r) => r.name)).toEqual([
      "Parallel t1",
      "Parallel t2",
      "Parallel t3",
    ]);
    // Distinct workerIds and sessionIds across parallel executions
    expect(new Set(suiteResult.results.map((r) => r.workerId)).size).toBe(3);
    expect(new Set(suiteResult.results.map((r) => r.sessionId)).size).toBe(3);
  });
});
