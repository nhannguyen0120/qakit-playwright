import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRuntimeFromConfig, runTestFile } from "@qakit-pw/core";
import { afterEach, describe, expect, it } from "vitest";
import { createMobileActions } from "../src/index.js";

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

async function startMockAppiumServer(): Promise<{ url: string; state: { closed: boolean } }> {
  const state = { closed: false, lastInput: "" };
  const srv = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    const url = req.url ?? "/";

    res.setHeader("content-type", "application/json");
    if (req.method === "POST" && url === "/session") {
      res.end(JSON.stringify({ value: { sessionId: "sess-android-1", capabilities: body } }));
      return;
    }
    if (req.method === "POST" && url === "/session/sess-android-1/element") {
      res.end(
        JSON.stringify({
          value: { "element-6066-11e4-a52e-4f735466cecf": `el-${String(body.value)}` },
        }),
      );
      return;
    }
    if (req.method === "POST" && url.endsWith("/value")) {
      state.lastInput = String(body.text ?? "");
      res.end(JSON.stringify({ value: null }));
      return;
    }
    if (req.method === "POST" && url.endsWith("/click")) {
      res.end(JSON.stringify({ value: null }));
      return;
    }
    if (req.method === "GET" && url.endsWith("/text")) {
      res.end(JSON.stringify({ value: `Welcome ${state.lastInput}` }));
      return;
    }
    if (req.method === "GET" && url.endsWith("/displayed")) {
      res.end(JSON.stringify({ value: true }));
      return;
    }
    if (req.method === "GET" && url.endsWith("/screenshot")) {
      res.end(JSON.stringify({ value: Buffer.from("PNG").toString("base64") }));
      return;
    }
    if (req.method === "DELETE" && url === "/session/sess-android-1") {
      state.closed = true;
      res.end(JSON.stringify({ value: null }));
      return;
    }
    res.writeHead(404);
    res.end(JSON.stringify({ value: { error: "not found", message: url } }));
  });
  servers.push(srv);
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  return { url: `http://127.0.0.1:${(srv.address() as { port: number }).port}`, state };
}

describe("@qakit-pw/mobile plugin (Appium 2 W3C WebDriver)", () => {
  it("runs a full native mobile YAML flow (startSession, fill, tap, assertVisible, assertText, screenshot, closeSession)", async () => {
    const appium = await startMockAppiumServer();
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-mobile-test-"));
    tempDirs.push(dir);

    const runtime = createRuntimeFromConfig(
      {
        apps: { mobileApp: { baseUrl: "http://127.0.0.1:4723" } },
        actions: createMobileActions({ serverUrl: appium.url }),
      },
      path.join(dir, "qakit.config.ts"),
    );

    const yamlPath = path.join(dir, "mobile-login.yaml");
    await fs.writeFile(
      yamlPath,
      `name: "Android Login Flow"
app: "mobileApp"
steps:
  - action: "mobile.startSession"
    with:
      platformName: "Android"
      deviceName: "Pixel_8_API_34"
      appPackage: "com.example.shop"
  - action: "mobile.fill"
    with:
      using: "accessibility id"
      value: "email-input"
      text: "qa@example.com"
  - action: "mobile.tap"
    with:
      selector:
        by: "accessibilityId"
        value: "login-btn"
  - action: "mobile.assertVisible"
    with:
      selector:
        by: "testId"
        value: "welcome-banner"
  - action: "mobile.assertText"
    with:
      using: "accessibility id"
      value: "welcome-banner"
      expected: "Welcome qa@example.com"
  - action: "mobile.screenshot"
    with: {}
afterSteps:
  - action: "mobile.closeSession"
    with: {}
`,
      "utf8",
    );

    const res = await runTestFile(runtime, yamlPath, {
      artifactsDir: path.join(dir, "artifacts"),
    });
    expect(res.status).toBe("passed");
    expect(res.steps).toHaveLength(6);
    expect(res.afterSteps).toHaveLength(1);
    expect(appium.state.closed).toBe(true);
  });
});
