#!/usr/bin/env node
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { loadQakitConfig } from "@qakit-pw/core";
import { startStudioServer } from "./index.js";

function openBrowser(url: string): void {
  if (process.env.CI) return;
  try {
    if (process.platform === "win32") {
      execFile("cmd.exe", ["/c", "start", "", url], { windowsHide: true }, () => {});
    } else if (process.platform === "darwin") {
      execFile("open", [url], () => {});
    } else {
      execFile("xdg-open", [url], () => {});
    }
  } catch {
    // Non-fatal if browser launcher is unavailable
  }
}

async function findConfig(explicit?: string): Promise<string> {
  if (explicit) return path.resolve(explicit);
  for (const name of ["qakit.config.ts", "qakit.config.js", "qakit.config.mjs"]) {
    const candidate = path.resolve(name);
    try {
      await fs.access(candidate);
      return candidate;
    } catch {
      // try next
    }
  }
  throw new Error(
    `No qakit.config.{ts,js,mjs} found in "${process.cwd()}". Run "npx qakit init" first or pass --config <path>.`,
  );
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  let configOpt: string | undefined;
  let portOpt: number | undefined;
  let shouldOpen = true;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if ((arg === "-c" || arg === "--config") && args[i + 1]) {
      configOpt = args[++i];
    } else if ((arg === "-p" || arg === "--port") && args[i + 1]) {
      portOpt = Number.parseInt(args[++i]!, 10);
    } else if (arg === "--no-open") {
      shouldOpen = false;
    }
  }

  const configPath = await findConfig(configOpt);
  const runtime = await loadQakitConfig(configPath);
  const handle = await startStudioServer(runtime, { port: portOpt });
  console.log(`qakit studio running at ${handle.url}`);
  console.log("Press Ctrl+C to stop.");
  if (shouldOpen) openBrowser(handle.url);

  const shutdown = () => {
    void handle.close().finally(() => process.exit(0));
  };
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
