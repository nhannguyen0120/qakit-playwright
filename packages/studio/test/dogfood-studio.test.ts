import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRuntimeFromConfig, runTestAssetFile } from "@qakit-pw/core";
import { afterEach, describe, expect, it } from "vitest";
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

describe("Dogfooding E2E: qakit testing qakit Studio via YAML", () => {
  it("runs a declarative qakit YAML test against the live qakit Studio web UI", async () => {
    const targetDir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-dogfood-target-"));
    tempDirs.push(targetDir);

    await fs.mkdir(path.join(targetDir, "tests", "smoke"), { recursive: true });
    await fs.writeFile(
      path.join(targetDir, "tests", "smoke", "sample.yaml"),
      `name: "Sample Smoke"\napp: "demo"\nsteps:\n  - action: "ui.goto"\n    with:\n      url: "/"\n`,
      "utf8",
    );

    const targetRuntime = createRuntimeFromConfig(
      { apps: { demo: { baseUrl: "http://127.0.0.1:1" } } },
      path.join(targetDir, "qakit.config.ts"),
    );
    const studio = await startStudioServer(targetRuntime, { port: 0 });
    handles.push(studio);

    // Now use qakit itself to test the live qakit Studio UI!
    const dogfoodDir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-dogfood-runner-"));
    tempDirs.push(dogfoodDir);
    const dogfoodRuntime = createRuntimeFromConfig(
      { apps: { studio: { baseUrl: studio.url } } },
      path.join(dogfoodDir, "qakit.config.ts"),
    );

    const dogfoodYaml = path.join(dogfoodDir, "studio-e2e.yaml");
    await fs.writeFile(
      dogfoodYaml,
      `name: "qakit Studio Dogfooding E2E"
app: "studio"
tags: ["dogfood"]
steps:
  - name: "Open Studio Dashboard"
    action: "ui.goto"
    with:
      url: "/"
  - name: "Verify Studio header, Health strip, and Browser selector"
    action: "ui.assertVisible"
    with:
      selector: "#global-browser"
  - name: "Verify Dashboard Workspace Health & Quickstart strip"
    action: "ui.assertVisible"
    with:
      selector: "#dashboard-quickstart"
  - name: "Toggle Run Options popover"
    action: "ui.click"
    with:
      selector: "#btn-run-opts"
  - name: "Verify Run Mode control inside popover"
    action: "ui.assertVisible"
    with:
      selector: "#global-run-mode"
  - name: "Open Test Case Folder Tree tab"
    action: "ui.click"
    with:
      selector: "[data-nav='testcase']"
  - name: "Verify Live Validation Pill in Test Case toolbar"
    action: "ui.assertVisible"
    with:
      selector: "#tc-valid-badge"
  - name: "Verify + Folder button opens accessible In-App Dialog"
    action: "ui.click"
    with:
      selector: "#btn-tc-folder"
  - name: "Verify In-App Dialog modal is visible"
    action: "ui.assertVisible"
    with:
      selector: "#dialog-input"
  - name: "Cancel In-App Dialog modal"
    action: "ui.click"
    with:
      selector: "#dialog-cancel"
  - name: "Open Config & MCP tab"
    action: "ui.click"
    with:
      selector: "[data-nav='config']"
  - name: "Verify MCP Integration Copy button"
    action: "ui.assertVisible"
    with:
      selector: "#btn-copy-mcp-stdio"
`,
      "utf8",
    );

    const results = await runTestAssetFile(dogfoodRuntime, dogfoodYaml);
    expect(results).toHaveLength(1);
    expect(results[0]?.status).toBe("passed");
    expect(results[0]?.steps).toHaveLength(12);
  }, 25_000);
});
