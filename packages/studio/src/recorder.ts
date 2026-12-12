import { type ChildProcess, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import type { LoadedQakitRuntime } from "@qakit-pw/core";
import {
  type TranspiledYamlStep,
  transpilePlaywrightCodegenToYamlSteps,
} from "./codegen-parser.js";

const require = createRequire(import.meta.url);

function resolvePlaywrightCliScript(): string {
  const pkgJsonPath = require.resolve("playwright/package.json");
  return path.join(path.dirname(pkgJsonPath), "cli.js");
}

function buildSafeStartUrl(baseUrl: string, startPath: string): string {
  const parsed = /^https?:\/\//i.test(startPath)
    ? new URL(startPath)
    : new URL(startPath, baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported recording URL protocol "${parsed.protocol}". Use http or https.`);
  }
  return parsed.toString();
}

export type RecorderBrowserChoice = "chromium" | "chrome" | "msedge" | "firefox" | "webkit";

const VALID_BROWSERS: ReadonlySet<string> = new Set<RecorderBrowserChoice>([
  "chromium",
  "chrome",
  "msedge",
  "firefox",
  "webkit",
]);

function killProcessTree(proc: ChildProcess): void {
  if (!proc.pid || proc.killed) return;
  try {
    if (process.platform === "win32") {
      const killer = spawn("taskkill", ["/PID", String(proc.pid), "/T", "/F"], {
        stdio: "ignore",
        windowsHide: true,
        shell: false,
      });
      killer.on("error", () => {});
    } else {
      process.kill(-proc.pid, "SIGTERM");
    }
  } catch {
    try {
      proc.kill();
    } catch {
      // Process already exited
    }
  }
}

/**
 * Launches Playwright's genuine `playwright codegen` inspector and transpiles
 * recorded browser interactions in real time into `qakit` declarative YAML steps.
 * Preserves captured steps when the user closes Codegen directly and cleans up temp files.
 */
export class StudioRecorderController {
  private active:
    | {
        proc: ChildProcess;
        appId: string;
        baseUrl: string;
        outputFile: string;
        stderrChunks: string[];
      }
    | undefined;

  private lastSnapshot: {
    appId?: string;
    steps: TranspiledYamlStep[];
    rawCode: string;
    error?: string;
  } = {
    steps: [],
    rawCode: "",
  };

  constructor(private readonly runtime: LoadedQakitRuntime) {}

  isRecording(): boolean {
    return Boolean(this.active);
  }

  private async finalizeHandle(
    handle: {
      appId: string;
      baseUrl: string;
      outputFile: string;
      stderrChunks: string[];
    },
    exitCode?: number | null,
  ): Promise<{ steps: TranspiledYamlStep[]; rawCode: string; error?: string }> {
    let rawCode = "";
    try {
      rawCode = await fs.readFile(handle.outputFile, "utf8");
    } catch {
      rawCode = "";
    }
    const steps = transpilePlaywrightCodegenToYamlSteps(rawCode, handle.baseUrl);
    const stderrText = handle.stderrChunks.join("").trim();
    const error =
      exitCode && exitCode !== 0 && stderrText
        ? `Playwright Codegen exited (${exitCode}): ${stderrText.slice(0, 400)}`
        : undefined;
    this.lastSnapshot = { appId: handle.appId, steps, rawCode, ...(error ? { error } : {}) };
    await fs.rm(handle.outputFile, { force: true }).catch(() => {});
    return { steps, rawCode, ...(error ? { error } : {}) };
  }

  async start(options: { appId: string; url?: string; env?: string; browser?: string }): Promise<{
    recording: true;
    appId: string;
    startUrl: string;
    browser: RecorderBrowserChoice;
    engine: "playwright-codegen";
  }> {
    const appCfg = this.runtime.resolveAppConfig(options.appId, options.env || undefined);
    if (!appCfg) {
      throw new Error(`Unknown app "${options.appId}".`);
    }
    const browserChoice: RecorderBrowserChoice =
      options.browser && VALID_BROWSERS.has(options.browser)
        ? (options.browser as RecorderBrowserChoice)
        : "chromium";
    await this.stop();

    const fullUrl = buildSafeStartUrl(appCfg.baseUrl, options.url || "/");
    const recDir = path.join(this.runtime.workspaceRoot, ".qakit", "recordings");
    await fs.mkdir(recDir, { recursive: true });
    const outputFile = path.join(recDir, `rec-${crypto.randomUUID().slice(0, 8)}.js`);
    await fs.writeFile(outputFile, "", "utf8");

    const cliScript = resolvePlaywrightCliScript();
    const args = [cliScript, "codegen", "--target=javascript", "--output", outputFile];
    if (browserChoice === "chrome" || browserChoice === "msedge") {
      args.push("--channel", browserChoice);
    } else if (browserChoice === "firefox" || browserChoice === "webkit") {
      args.push("--browser", browserChoice);
    }
    args.push(fullUrl);

    const proc = spawn(process.execPath, args, {
      cwd: this.runtime.workspaceRoot,
      detached: true,
      windowsHide: false,
      stdio: ["ignore", "ignore", "pipe"],
      shell: false,
    });

    const stderrChunks: string[] = [];
    proc.stderr?.on("data", (chunk: Buffer) => {
      if (stderrChunks.length < 20) {
        stderrChunks.push(chunk.toString("utf8"));
      }
    });

    const handle = {
      proc,
      appId: options.appId,
      baseUrl: appCfg.baseUrl,
      outputFile,
      stderrChunks,
    };
    this.active = handle;
    this.lastSnapshot = { appId: options.appId, steps: [], rawCode: "" };

    proc.once("error", (err) => {
      stderrChunks.push(err.message);
      if (this.active === handle) {
        this.active = undefined;
        void this.finalizeHandle(handle, 1);
      }
    });

    proc.once("exit", (code) => {
      if (this.active === handle) {
        this.active = undefined;
        void this.finalizeHandle(handle, code);
      }
    });

    return {
      recording: true,
      appId: options.appId,
      startUrl: fullUrl,
      browser: browserChoice,
      engine: "playwright-codegen",
    };
  }

  async readCurrentSteps(): Promise<{
    recording: boolean;
    appId?: string;
    steps: TranspiledYamlStep[];
    rawCode: string;
    error?: string;
  }> {
    if (!this.active) {
      return {
        recording: false,
        appId: this.lastSnapshot.appId,
        steps: this.lastSnapshot.steps,
        rawCode: this.lastSnapshot.rawCode,
        ...(this.lastSnapshot.error ? { error: this.lastSnapshot.error } : {}),
      };
    }
    try {
      const rawCode = await fs.readFile(this.active.outputFile, "utf8");
      const steps = transpilePlaywrightCodegenToYamlSteps(rawCode, this.active.baseUrl);
      this.lastSnapshot = { appId: this.active.appId, steps, rawCode };
      return { recording: true, appId: this.active.appId, steps, rawCode };
    } catch {
      return {
        recording: true,
        appId: this.active.appId,
        steps: this.lastSnapshot.steps,
        rawCode: this.lastSnapshot.rawCode,
      };
    }
  }

  async stop(): Promise<{ steps: TranspiledYamlStep[]; rawCode: string; error?: string }> {
    if (!this.active) {
      return {
        steps: this.lastSnapshot.steps,
        rawCode: this.lastSnapshot.rawCode,
        ...(this.lastSnapshot.error ? { error: this.lastSnapshot.error } : {}),
      };
    }
    const current = this.active;
    this.active = undefined;

    killProcessTree(current.proc);

    return this.finalizeHandle(current, 0);
  }
}
