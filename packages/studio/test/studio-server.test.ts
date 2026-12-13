import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRuntimeFromConfig, defineAction } from "@qakit-pw/core";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { type StudioServerHandle, startStudioServer } from "../src/index.js";

const tempDirs: string[] = [];
const handles: StudioServerHandle[] = [];

afterEach(async () => {
  while (handles.length > 0) {
    await handles.pop()!.close();
  }
  while (tempDirs.length > 0) {
    await fs.rm(tempDirs.pop()!, { recursive: true, force: true });
  }
});

describe("@qakit-pw/studio Local Server Bridge", () => {
  it("serves UI, scopes actions per app, round-trips YAML CRUD, and blocks non-YAML writes", async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-studio-"));
    tempDirs.push(dir);

    const runtime = createRuntimeFromConfig(
      {
        apps: {
          storefront: { baseUrl: "http://127.0.0.1:1" },
          admin: { baseUrl: "http://127.0.0.1:1" },
        },
        actions: [
          defineAction({
            id: "storefront.login",
            scope: "storefront",
            description: "Storefront login",
            inputSchema: z.object({ email: z.string() }),
            async run() {
              return { ok: true };
            },
          }),
          defineAction({
            id: "admin.approve",
            scope: "admin",
            description: "Admin approve",
            inputSchema: z.object({}),
            async run() {
              return { ok: true };
            },
          }),
        ],
      },
      path.join(dir, "qakit.config.ts"),
    );

    const studio = await startStudioServer(runtime, { port: 0 });
    handles.push(studio);

    // 1. Serves Studio HTML with XSS escapeHtml & fixed numeric regex
    const htmlRes = await fetch(studio.url);
    expect(htmlRes.status).toBe(200);
    const html = await htmlRes.text();
    expect(html).toContain("qakit studio");
    expect(html).toContain("function escapeHtml(");
    expect(html).toContain("/^-?\\d+(\\.\\d+)?$/");

    // 1b. Blocks cross-origin CSRF and non-data file inspection
    const csrfRes = await fetch(`${studio.url}/api/meta`, {
      headers: { origin: "http://evil.example" },
    });
    expect(csrfRes.status).toBe(403);

    const badDataRes = await fetch(`${studio.url}/api/data-keys?path=qakit.config.ts`);
    expect(badDataRes.status).toBe(400);

    // 1c. Supports 2-way JSON <-> YAML conversion
    const convRes = await fetch(`${studio.url}/api/test/convert`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        testCase: {
          name: "Converted",
          app: "storefront",
          steps: [{ action: "storefront.login", with: { email: "a@b.com" } }],
        },
      }),
    });
    expect(convRes.status).toBe(200);
    const conv = (await convRes.json()) as { rawYaml: string };
    expect(conv.rawYaml).toContain("name: Converted");

    // 2. Scopes actions strictly by app
    const sfActions = (await (await fetch(`${studio.url}/api/actions?app=storefront`)).json()) as {
      actions: Array<{ id: string }>;
    };
    const sfIds = sfActions.actions.map((a) => a.id);
    expect(sfIds).toContain("storefront.login");
    expect(sfIds).not.toContain("admin.approve");

    // 3. Blocks non-YAML file writes
    const badSave = await fetch(`${studio.url}/api/test`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: "qakit.config.ts", rawYaml: "hacked" }),
    });
    expect(badSave.status).toBe(400);

    // 4. Round-trips valid YAML test case
    const saveRes = await fetch(`${studio.url}/api/test`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        path: "tests/studio-smoke.yaml",
        testCase: {
          name: "Studio Smoke",
          app: "storefront",
          steps: [{ action: "storefront.login", with: { email: "qa@example.com" } }],
        },
      }),
    });
    expect(saveRes.status).toBe(200);

    const files = (await (await fetch(`${studio.url}/api/files`)).json()) as { tests: string[] };
    expect(files.tests).toContain("tests/studio-smoke.yaml");

    const loaded = (await (
      await fetch(`${studio.url}/api/test?path=tests/studio-smoke.yaml`)
    ).json()) as { testCase: { name: string } };
    expect(loaded.testCase.name).toBe("Studio Smoke");

    // 5. Suite CRUD + Dashboard + Data CRUD + Config + Reports
    const suiteSave = await fetch(`${studio.url}/api/suite`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        path: "suites/smoke.suite.json",
        suite: { name: "Studio Suite", workers: 2, tests: ["../tests/studio-smoke.yaml"] },
      }),
    });
    expect(suiteSave.status).toBe(200);

    const dataSave = await fetch(`${studio.url}/api/data`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        path: "data/demo.data.js",
        content: 'export default { customer: { email: "qa@example.com" } };\n',
      }),
    });
    expect(dataSave.status).toBe(200);

    const dash = (await (await fetch(`${studio.url}/api/dashboard`)).json()) as {
      counts: { tests: number; suites: number; dataFiles: number };
      suites: Array<{ name: string }>;
    };
    expect(dash.counts.tests).toBe(1);
    expect(dash.counts.suites).toBe(1);
    expect(dash.counts.dataFiles).toBe(1);
    expect(dash.suites[0]?.name).toBe("Studio Suite");

    const cfg = (await (await fetch(`${studio.url}/api/config`)).json()) as {
      apps: Array<{ id: string }>;
    };
    expect(cfg.apps.map((a) => a.id)).toEqual(["storefront", "admin"]);

    // 6. Blocks write SQL at /api/db/query API boundary and rejects path traversal
    const badSql = await fetch(`${studio.url}/api/db/query`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ appId: "storefront", sql: "DROP TABLE orders" }),
    });
    expect(badSql.status).toBe(400);

    const traversal = await fetch(`${studio.url}/api/test?path=../outside.yaml`);
    expect(traversal.status).toBe(500);

    // 7. Multi-case YAML asset + Visual Data Object + .env Manager
    const multiSave = await fetch(`${studio.url}/api/test`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        path: "tests/multi-case.yaml",
        asset: {
          name: "Auth Feature",
          app: "storefront",
          cases: [
            {
              name: "Valid Login",
              steps: [{ action: "storefront.login", with: { email: "a@b.com" } }],
            },
            {
              name: "Second Case",
              steps: [{ action: "storefront.login", with: { email: "c@d.com" } }],
            },
          ],
        },
      }),
    });
    expect(multiSave.status).toBe(200);

    const visualDataSave = await fetch(`${studio.url}/api/data`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        path: "data/visual.data.ts",
        dataObject: { user: { email: "visual@example.com", age: 30 } },
      }),
    });
    expect(visualDataSave.status).toBe(200);

    const envSave = await fetch(`${studio.url}/api/env`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        file: ".env",
        entries: [
          { key: "DEMO_URL", value: "http://127.0.0.1:4310" },
          { key: "ADMIN_SECRET", value: "top-secret" },
        ],
      }),
    });
    expect(envSave.status).toBe(200);

    const envKeys = (await (await fetch(`${studio.url}/api/env/keys`)).json()) as {
      keys: string[];
    };
    expect(envKeys.keys).toContain("$env.DEMO_URL");
    expect(envKeys.keys).toContain("$env.ADMIN_SECRET");

    const badEnvFile = await fetch(`${studio.url}/api/env?file=package.json`);
    expect(badEnvFile.status).toBe(400);

    // 8. Regression checks: env traversal blocked, invalid dataObject rejected, isDynamicSource flag accurate
    const badEnvKeys = await fetch(`${studio.url}/api/env/keys?env=../../outside`);
    expect(badEnvKeys.status).toBe(400);

    const badDataObject = await fetch(`${studio.url}/api/data`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: "data/bad.data.ts", dataObject: ["not", "an", "object"] }),
    });
    expect(badDataObject.status).toBe(400);

    const staticMeta = (await (
      await fetch(`${studio.url}/api/data?path=${encodeURIComponent("data/visual.data.ts")}`)
    ).json()) as { isDynamicSource: boolean };
    expect(staticMeta.isDynamicSource).toBe(false);

    await fetch(`${studio.url}/api/data`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        path: "data/dynamic.data.ts",
        content: "export default () => ({ ts: Date.now() });\n",
      }),
    });
    const dynamicMeta = (await (
      await fetch(`${studio.url}/api/data?path=${encodeURIComponent("data/dynamic.data.ts")}`)
    ).json()) as { isDynamicSource: boolean };
    expect(dynamicMeta.isDynamicSource).toBe(true);

    // 9. Group 1 endpoints: action scaffold, trace validation, HTML report export
    const scaffoldOk = await fetch(`${studio.url}/api/actions/scaffold`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ appId: "storefront", actionName: "quickCheck" }),
    });
    expect(scaffoldOk.status).toBe(200);
    const scaffoldDup = await fetch(`${studio.url}/api/actions/scaffold`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ appId: "storefront", actionName: "quickCheck" }),
    });
    expect(scaffoldDup.status).toBe(409);

    const badTraceExt = await fetch(`${studio.url}/api/reports/trace`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: "qakit.config.ts" }),
    });
    expect(badTraceExt.status).toBe(400);

    const missingTrace = await fetch(`${studio.url}/api/reports/trace`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: ".qakit/artifacts/missing.zip" }),
    });
    expect(missingTrace.status).toBe(404);

    const missingHtml = await fetch(`${studio.url}/api/reports/html?id=does-not-exist`);
    expect(missingHtml.status).toBe(404);

    // 10. Embedded Playwright Trace Viewer static serving, redirect, traversal guards, and Allure API
    const tvRedirect = await fetch(`${studio.url}/trace-viewer`, { redirect: "manual" });
    expect(tvRedirect.status).toBe(302);
    expect(tvRedirect.headers.get("location")).toBe("/trace-viewer/");

    const tvRes = await fetch(`${studio.url}/trace-viewer/index.html`);
    expect(tvRes.status).toBe(200);
    expect(tvRes.headers.get("content-type")).toContain("text/html");

    const tvTraversal = await fetch(`${studio.url}/trace-viewer/%2e%2e/%2e%2e/package.json`);
    expect([400, 404]).toContain(tvTraversal.status);

    const badTraceFile = await fetch(`${studio.url}/api/trace-file?path=qakit.config.ts`);
    expect(badTraceFile.status).toBe(400);

    const traceTraversal = await fetch(`${studio.url}/api/trace-file?path=../../outside.zip`);
    expect(traceTraversal.status).toBe(400);

    const traceDir = path.join(dir, ".qakit", "artifacts");
    await fs.mkdir(traceDir, { recursive: true });
    const sampleTracePath = path.join(traceDir, "sample-trace.zip");
    await fs.writeFile(sampleTracePath, Buffer.from(`PK\x05\x06${"\x00".repeat(18)}`));
    const goodTraceRes = await fetch(
      `${studio.url}/api/trace-file?path=${encodeURIComponent(".qakit/artifacts/sample-trace.zip")}`,
    );
    expect(goodTraceRes.status).toBe(200);
    expect(goodTraceRes.headers.get("content-type")).toBe("application/zip");

    const missingAllure = await fetch(`${studio.url}/api/reports/allure`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: "does-not-exist" }),
    });
    expect(missingAllure.status).toBe(404);

    // 11. Folder Tree CRUD, auto-refactoring move, and Add Folder to Suite
    const mkFolder = await fetch(`${studio.url}/api/folders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: "tests/auth" }),
    });
    expect(mkFolder.status).toBe(200);

    const moved = await fetch(`${studio.url}/api/assets/move`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ from: "tests/multi-case.yaml", to: "tests/auth/multi-case.yaml" }),
    });
    expect(moved.status).toBe(200);

    const addFolderSuite = await fetch(`${studio.url}/api/suite/add-folder`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ suitePath: "suites/auth.suite.json", folder: "tests/auth" }),
    });
    expect(addFolderSuite.status).toBe(200);

    const filesTree = (await (await fetch(`${studio.url}/api/files`)).json()) as {
      tree: { tests: Array<{ name: string; kind: string }> };
    };
    expect(filesTree.tree.tests.some((n) => n.kind === "folder" && n.name === "tests")).toBe(true);

    // 12. Workspace Health endpoint (/api/health) & strict CSP headers on GET /
    const rootRes = await fetch(`${studio.url}/`);
    expect(rootRes.status).toBe(200);
    expect(rootRes.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(rootRes.headers.get("referrer-policy")).toBe("no-referrer");
    const rootHtml = await rootRes.text();
    expect(rootHtml).toContain('id="btn-run-opts"');
    expect(rootHtml).toContain('id="dialog-backdrop"');
    expect(rootHtml).toContain("btn-copy-md-summary");
    expect(rootHtml).toContain("tc-valid-badge");
    expect(rootHtml).not.toMatch(/\b(?:window\.)?(?:prompt|confirm)\s*\(/);

    const healthRes = await fetch(`${studio.url}/api/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as {
      status: string;
      nodeVersion: string;
      playwrightChromiumInstalled: boolean;
      appsCount: number;
      dbConfiguredCount: number;
      assets: { tests: number; suites: number; dataFiles: number };
      plugins: { k6Installed: boolean; nucleiInstalled: boolean; appiumInstalled: boolean };
    };
    expect(["ok", "degraded"]).toContain(health.status);
    expect(health.nodeVersion).toBe(process.version);
    expect(typeof health.playwrightChromiumInstalled).toBe("boolean");
    expect(typeof health.plugins.k6Installed).toBe("boolean");
    expect(typeof health.plugins.nucleiInstalled).toBe("boolean");
    expect(typeof health.plugins.appiumInstalled).toBe("boolean");
    expect(health.appsCount).toBe(2);
    expect(health.dbConfiguredCount).toBe(0);
    expect(health.assets.tests).toBeGreaterThanOrEqual(1);
    expect(health.assets.suites).toBeGreaterThanOrEqual(1);

    // 11. Optional plugin catalog in /api/actions, availablePlugins in /api/config, and togglePlugin validation
    const actionsWithOpt = (await (
      await fetch(`${studio.url}/api/actions?app=storefront`)
    ).json()) as {
      actions: Array<{ id: string; enabled?: boolean; pluginPackage?: string }>;
    };
    const mobileStart = actionsWithOpt.actions.find((a) => a.id === "mobile.startSession");
    expect(mobileStart).toBeDefined();
    expect(mobileStart?.enabled).toBe(false);
    expect(mobileStart?.pluginPackage).toBe("@qakit-pw/mobile");

    const cfgRes = (await (await fetch(`${studio.url}/api/config`)).json()) as {
      availablePlugins: Array<{
        package: string;
        id: string;
        installed: boolean;
        enabled: boolean;
      }>;
    };
    expect(cfgRes.availablePlugins.map((p) => p.package)).toEqual([
      "@qakit-pw/mobile",
      "@qakit-pw/perf",
      "@qakit-pw/security",
    ]);

    const badPkgToggle = await fetch(`${studio.url}/api/config`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        patch: { togglePlugin: { package: "@qakit-pw/evil", enabled: true } },
      }),
    });
    expect(badPkgToggle.status).toBe(400);

    const badUrlToggle = await fetch(`${studio.url}/api/config`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        patch: {
          togglePlugin: { package: "@qakit-pw/mobile", enabled: true, serverUrl: 123 },
        },
      }),
    });
    expect(badUrlToggle.status).toBe(400);

    const uninstalledToggle = await fetch(`${studio.url}/api/config`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        patch: { togglePlugin: { package: "@qakit-pw/mobile", enabled: true } },
      }),
    });
    expect([200, 400]).toContain(uninstalledToggle.status);
  });
});
