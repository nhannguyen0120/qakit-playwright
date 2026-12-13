#!/usr/bin/env node
import { execFile } from "node:child_process";
import { watch as fsWatch } from "node:fs";
import fs from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  type BrowserEngineName,
  checkCommandAvailable,
  exportJsonSuiteJsonSchema,
  exportYamlTestCaseJsonSchema,
  formatConsoleReport,
  formatHtmlReport,
  formatJsonReport,
  formatJunitXmlReport,
  formatSarifReport,
  getPlaywrightExecutablePath,
  type LogLevel,
  loadDataModule,
  loadJsonTestSuite,
  loadQakitConfig,
  loadYamlTestAsset,
  parseShardSpec,
  QakitLogger,
  resolveSafePath,
  runTestAssetFile,
  runTestFolder,
  runTestSuiteFile,
  type SuiteRunResult,
  type TraceMode,
  writeAllureResults,
} from "@qakit-pw/core";
import { startQakitMcpHttpServer, startQakitMcpStdioServer } from "@qakit-pw/mcp";
import { startStudioServer } from "@qakit-pw/studio";
import { Command } from "commander";

async function resolveConfigPath(configOpt?: string): Promise<string> {
  if (configOpt) return path.resolve(configOpt);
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
    `No qakit.config.{ts,js,mjs} found in "${process.cwd()}". Run "qakit init" to scaffold a workspace or pass --config <path>.`,
  );
}

async function resolveRuntime(configOpt?: string) {
  const configPath = await resolveConfigPath(configOpt);
  return loadQakitConfig(configPath);
}

function openBrowserUrl(url: string): void {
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
    // Ignore if OS browser launcher is unavailable
  }
}

export function createCliProgram(): Command {
  const program = new Command();
  program
    .name("qakit")
    .description(
      "Keyword-driven Playwright + API + Read-Only DB testing framework & Domain-Aware MCP",
    )
    .version("0.2.0");

  program
    .command("run <target>")
    .description("Run a YAML test case or JSON test suite")
    .option("-c, --config <path>", "Path to qakit.config.ts", "qakit.config.ts")
    .option("-e, --env <name>", "Environment name from qakit.config.ts environments")
    .option(
      "-b, --browser <engine>",
      "Playwright browser engine: chromium | firefox | webkit",
      (val: string): BrowserEngineName => {
        const valid: readonly BrowserEngineName[] = ["chromium", "firefox", "webkit"];
        if (!valid.includes(val as BrowserEngineName)) {
          throw new Error(`Invalid --browser "${val}". Allowed: ${valid.join(", ")}.`);
        }
        return val as BrowserEngineName;
      },
      "chromium",
    )
    .option("--headed", "Run Playwright browser in headed mode", false)
    .option("--debug", "Enable Playwright Inspector (PWDEBUG=1) in headed mode", false)
    .option("--watch", "Watch target files and re-run on save", false)
    .option("--case <index>", "Run a single 0-based case index inside a multi-case YAML", (val) => {
      const parsed = Number.parseInt(val, 10);
      if (!Number.isInteger(parsed) || parsed < 0) {
        throw new Error("--case must be a non-negative integer.");
      }
      return parsed;
    })
    .option("--slow-mo <ms>", "Slow down Playwright operations by N ms for debugging", (val) => {
      const parsed = Number.parseInt(val, 10);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 10000) {
        throw new Error("--slow-mo must be an integer between 0 and 10000.");
      }
      return parsed;
    })
    .option("-w, --workers <count>", "Parallel workers for JSON suites", (val) => {
      const parsed = Number.parseInt(val, 10);
      if (!Number.isInteger(parsed) || parsed < 1 || parsed > 32) {
        throw new Error("--workers must be an integer between 1 and 32.");
      }
      return parsed;
    })
    .option("--tag <tags>", "Comma-separated tags to include (suites)")
    .option("--exclude-tag <tags>", "Comma-separated tags to exclude (suites)")
    .option("--shard <spec>", 'CI sharding spec "<index>/<total>" (e.g. "1/4")')
    .option("--screenshot-on-failure", "Auto-capture screenshot on UI test failure", false)
    .option("--screenshot-every-step", "Capture screenshot evidence after every UI step", false)
    .option(
      "--trace <mode>",
      "Playwright trace mode: off | on | retain-on-failure",
      (val: string): TraceMode => {
        const valid: readonly TraceMode[] = ["off", "on", "retain-on-failure"];
        if (!valid.includes(val as TraceMode)) {
          throw new Error(`Invalid --trace "${val}". Allowed: ${valid.join(", ")}.`);
        }
        return val as TraceMode;
      },
      "off",
    )
    .option(
      "-l, --log-level <level>",
      "Log level: debug | info | warn | error | silent",
      (val: string): LogLevel => {
        const valid: readonly LogLevel[] = ["debug", "info", "warn", "error", "silent"];
        if (!valid.includes(val as LogLevel)) {
          throw new Error(`Invalid --log-level "${val}". Allowed: ${valid.join(", ")}.`);
        }
        return val as LogLevel;
      },
      "silent",
    )
    .option(
      "-r, --report <format>",
      "Report format: console | json | junit | html | sarif",
      (val: string) => {
        const valid = ["console", "json", "junit", "html", "sarif"];
        if (!valid.includes(val)) {
          throw new Error(`Invalid --report "${val}". Allowed: ${valid.join(", ")}.`);
        }
        return val;
      },
      "console",
    )
    .option("--report-file <path>", "Write formatted report output to a file path")
    .option("--allure-results <dir>", "Write standard Allure 2/3 results + attachments directory")
    .action(
      async (
        target: string,
        opts: {
          config: string;
          env?: string;
          browser: BrowserEngineName;
          headed: boolean;
          debug: boolean;
          watch: boolean;
          case?: number;
          slowMo?: number;
          workers?: number;
          tag?: string;
          excludeTag?: string;
          shard?: string;
          screenshotOnFailure: boolean;
          screenshotEveryStep: boolean;
          trace: TraceMode;
          logLevel: LogLevel;
          report: string;
          reportFile?: string;
          allureResults?: string;
        },
      ) => {
        if (opts.debug) {
          process.env.PWDEBUG = "1";
        }
        const executeOnce = async () => {
          const runtime = await resolveRuntime(opts.config);
          const logger = new QakitLogger(opts.logLevel);
          const absTarget = path.resolve(target);
          const commonOpts = {
            env: opts.env,
            browserType: opts.browser,
            headed: opts.headed || opts.debug,
            slowMo: opts.slowMo,
            logger,
            screenshotOnFailure: opts.screenshotOnFailure,
            screenshotEveryStep: opts.screenshotEveryStep,
            trace: opts.trace,
          };
          let result: SuiteRunResult | Awaited<ReturnType<typeof runTestAssetFile>>[number];
          const targetStat = await fs.stat(absTarget).catch(() => null);
          if (targetStat?.isDirectory()) {
            const relFolder = path.relative(runtime.workspaceRoot, absTarget) || ".";
            result = await runTestFolder(runtime, relFolder, commonOpts);
          } else if (absTarget.endsWith(".json")) {
            result = await runTestSuiteFile(runtime, absTarget, {
              ...commonOpts,
              workers: opts.workers,
              tags: opts.tag
                ? opts.tag
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean)
                : undefined,
              excludeTags: opts.excludeTag
                ? opts.excludeTag
                    .split(",")
                    .map((t) => t.trim())
                    .filter(Boolean)
                : undefined,
              shard: opts.shard ? parseShardSpec(opts.shard) : undefined,
            });
          } else {
            const caseResults = await runTestAssetFile(runtime, absTarget, {
              ...commonOpts,
              ...(opts.case !== undefined ? { caseIndex: opts.case } : {}),
            });
            if (caseResults.length === 1 && caseResults[0]) {
              result = caseResults[0];
            } else {
              const passedCount = caseResults.filter((r) => r.status === "passed").length;
              const failedCount = caseResults.length - passedCount;
              result = {
                name: path.basename(absTarget),
                filePath: absTarget,
                workers: 1,
                status: failedCount === 0 ? "passed" : "failed",
                durationMs: caseResults.reduce((sum, r) => sum + r.durationMs, 0),
                passedCount,
                failedCount,
                results: caseResults,
              };
            }
          }

          let formatted: string;
          if (opts.report === "json") {
            formatted = formatJsonReport(result);
          } else if (opts.report === "junit") {
            formatted = formatJunitXmlReport(result);
          } else if (opts.report === "html") {
            formatted = formatHtmlReport(result);
          } else if (opts.report === "sarif") {
            formatted = formatSarifReport(result);
          } else {
            formatted = formatConsoleReport(result);
          }

          if (opts.reportFile) {
            const outPath = path.resolve(opts.reportFile);
            await fs.mkdir(path.dirname(outPath), { recursive: true });
            await fs.writeFile(outPath, formatted, "utf8");
            console.log(`REPORT WRITTEN: ${outPath}`);
          } else {
            console.log(formatted);
          }

          if (opts.allureResults) {
            const allureOut = await writeAllureResults(result, opts.allureResults, {
              envName: opts.env,
            });
            console.log(
              `ALLURE RESULTS WRITTEN: ${allureOut.outputDir} (${allureOut.resultCount} results, ${allureOut.attachmentCount} attachments)`,
            );
          }

          if (result.status !== "passed") {
            process.exitCode = 1;
          } else if (opts.watch) {
            process.exitCode = 0;
          }
        };

        await executeOnce();
        if (opts.watch) {
          const watchRoot = path.resolve(target);
          const watchStat = await fs.stat(watchRoot).catch(() => null);
          console.log(`\nWatching ${watchRoot} for changes (Ctrl+C to stop)...`);
          let timer: NodeJS.Timeout | undefined;
          let running = false;
          const watcher = fsWatch(
            watchRoot,
            watchStat?.isDirectory() ? { recursive: true } : {},
            (_evt, fileName) => {
              if (fileName && !/\.(ya?ml|json|ts|js|mjs)$/i.test(fileName)) return;
              if (timer) clearTimeout(timer);
              timer = setTimeout(async () => {
                if (running) return;
                running = true;
                try {
                  console.log(
                    `\nChange detected${fileName ? ` (${fileName})` : ""}; re-running...`,
                  );
                  await executeOnce();
                } catch (err) {
                  console.error(err instanceof Error ? err.message : String(err));
                } finally {
                  running = false;
                }
              }, 250);
            },
          );
          process.once("SIGINT", () => {
            watcher.close();
            process.exit(0);
          });
        }
      },
    );

  program
    .command("validate [target]")
    .description(
      "Validate a YAML test case, folder, or JSON suite against config, actions, and $data",
    )
    .option("-c, --config <path>", "Path to qakit.config.ts", "qakit.config.ts")
    .option("-p, --path <path>", "Alias for target path")
    .action(async (target: string | undefined, opts: { config: string; path?: string }) => {
      const runtime = await resolveRuntime(opts.config);
      const absTarget = path.resolve(opts.path ?? target ?? "tests");

      const validateYaml = async (yamlTarget: string) => {
        const { filePath, testCases } = await loadYamlTestAsset(runtime.workspaceRoot, yamlTarget);
        for (const testCase of testCases) {
          if (!runtime.config.apps[testCase.app]) {
            const known = Object.keys(runtime.config.apps).join(", ");
            throw new Error(
              `Unknown app "${testCase.app}" in "${filePath}". Known apps: ${known}. Hint: register "${testCase.app}" in qakit.config.ts.`,
            );
          }
          let loadedData: Record<string, unknown> | undefined;
          if (testCase.data) {
            loadedData = await loadDataModule(runtime.workspaceRoot, testCase.data, filePath);
          }
          const hasTemplateToken = (val: unknown): boolean => {
            if (typeof val === "string") return /\$(?:data|vars|env|row|rowIndex)\b/.test(val);
            if (Array.isArray(val)) return val.some(hasTemplateToken);
            if (val && typeof val === "object") {
              return Object.values(val as Record<string, unknown>).some(hasTemplateToken);
            }
            return false;
          };
          const collectDataRefs = (val: unknown, out: string[] = []): string[] => {
            if (typeof val === "string") {
              for (const m of val.matchAll(/\$data\.([a-zA-Z0-9_.-]+)/g)) {
                if (m[1]) out.push(m[1]);
              }
            } else if (Array.isArray(val)) {
              for (const item of val) collectDataRefs(item, out);
            } else if (val && typeof val === "object") {
              for (const v of Object.values(val as Record<string, unknown>))
                collectDataRefs(v, out);
            }
            return out;
          };
          const hasDataKey = (obj: unknown, dotPath: string): boolean => {
            let cur: unknown = obj;
            for (const part of dotPath.split(".")) {
              if (cur === null || cur === undefined || typeof cur !== "object") return false;
              if (!Object.hasOwn(cur as object, part)) return false;
              cur = (cur as Record<string, unknown>)[part];
            }
            return true;
          };
          const allSteps = [
            ...(testCase.beforeSteps ?? []).map((step, i) => ({
              step,
              phase: "beforeSteps",
              index: i,
            })),
            ...testCase.steps.map((step, i) => ({ step, phase: "steps", index: i })),
            ...(testCase.afterSteps ?? []).map((step, i) => ({
              step,
              phase: "afterSteps",
              index: i,
            })),
          ];
          for (const item of allSteps) {
            let actionDef: ReturnType<typeof runtime.registry.resolve>;
            try {
              actionDef = runtime.registry.resolve(testCase.app, item.step.action);
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              throw new Error(
                `Validation failed in "${filePath}" (${testCase.name}) at ${item.phase} #${item.index + 1} (${item.step.action}): ${msg}`,
              );
            }
            const rawWith = item.step.with ?? {};
            const defaults = runtime.registry.getDefaultWith(testCase.app, item.step.action);
            const stepWith = defaults ? { ...defaults, ...rawWith } : rawWith;
            if (loadedData) {
              for (const ref of collectDataRefs(stepWith)) {
                if (!hasDataKey(loadedData, ref)) {
                  throw new Error(
                    `Validation failed in "${filePath}" (${testCase.name}) at ${item.phase} #${item.index + 1} (${item.step.action}): missing "$data.${ref}" in "${testCase.data}". Hint: export "${ref}" from "${testCase.data}" or update the token.`,
                  );
                }
              }
            }
            if (!hasTemplateToken(stepWith)) {
              const parsed = actionDef.inputSchema.safeParse(stepWith);
              if (!parsed.success) {
                const issues = parsed.error.issues
                  .map((iss) => `${iss.path.join(".") || "(input)"}: ${iss.message}`)
                  .join("; ");
                throw new Error(
                  `Validation failed in "${filePath}" (${testCase.name}) at ${item.phase} #${item.index + 1} (${item.step.action}): ${issues}. Hint: run "qakit list-actions --app ${testCase.app}" to check required parameters.`,
                );
              }
            }
          }
        }
        return filePath;
      };

      const stat = await fs.stat(absTarget).catch(() => null);
      if (stat?.isDirectory()) {
        const collectYaml = async (dir: string): Promise<string[]> => {
          const entries = await fs.readdir(dir, { withFileTypes: true });
          const files: string[] = [];
          for (const entry of entries) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
              files.push(...(await collectYaml(full)));
            } else if (/\.ya?ml$/i.test(entry.name)) {
              files.push(full);
            }
          }
          return files.sort();
        };
        const yamlFiles = await collectYaml(absTarget);
        if (yamlFiles.length === 0) {
          throw new Error(`No YAML test files found in directory: ${absTarget}`);
        }
        for (const file of yamlFiles) {
          const filePath = await validateYaml(file);
          console.log(`VALID test: ${filePath}`);
        }
        console.log(`VALID directory: ${yamlFiles.length} test file(s)`);
      } else if (absTarget.endsWith(".json")) {
        const { filePath, suite } = await loadJsonTestSuite(runtime.workspaceRoot, absTarget);
        if (suite.setup) {
          await validateYaml(path.resolve(path.dirname(filePath), suite.setup));
        }
        if (suite.teardown) {
          await validateYaml(path.resolve(path.dirname(filePath), suite.teardown));
        }
        for (const rel of suite.tests) {
          await validateYaml(path.resolve(path.dirname(filePath), rel));
        }
        console.log(`VALID suite: ${suite.name} (${suite.tests.length} test files)`);
      } else {
        const filePath = await validateYaml(absTarget);
        console.log(`VALID test: ${filePath}`);
      }
    });

  program
    .command("list-actions")
    .description("List registered Global and App-scoped actions")
    .option("-c, --config <path>", "Path to qakit.config.ts", "qakit.config.ts")
    .option("-a, --app <appId>", "Filter actions available for a specific target app")
    .option("--json", "Output JSON metadata with schemas", false)
    .action(async (opts: { config: string; app?: string; json: boolean }) => {
      const runtime = await resolveRuntime(opts.config);
      if (opts.app && !runtime.config.apps[opts.app]) {
        throw new Error(
          `Unknown app "${opts.app}". Available apps: ${Object.keys(runtime.config.apps).join(", ")}.`,
        );
      }

      if (opts.json) {
        const payload = opts.app
          ? runtime.registry.listSchemasForApp(opts.app)
          : runtime.registry.getAll().map((a) => ({
              id: a.id,
              scope: a.scope,
              description: a.description,
            }));
        console.log(JSON.stringify(payload, null, 2));
        return;
      }

      const actions = opts.app ? runtime.registry.getForApp(opts.app) : runtime.registry.getAll();
      for (const a of actions) {
        console.log(`[${a.scope}] ${a.id} - ${a.description}`);
      }
    });

  program
    .command("mcp")
    .description(
      "Start the Domain-Aware MCP server (Stdio by default, or --http for localhost HTTP)",
    )
    .option("-c, --config <path>", "Path to qakit.config.ts", "qakit.config.ts")
    .option("--http", "Run offline/local Streamable HTTP MCP server on 127.0.0.1", false)
    .option("-p, --port <port>", "Local HTTP port when --http is enabled (default 4330)", (val) => {
      const parsed = Number.parseInt(val, 10);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
        throw new Error("--port must be an integer between 0 and 65535.");
      }
      return parsed;
    })
    .action(async (opts: { config: string; http: boolean; port?: number }) => {
      const runtime = await resolveRuntime(opts.config);
      if (opts.http) {
        const handle = await startQakitMcpHttpServer(runtime, { port: opts.port });
        console.log(`qakit MCP (Streamable HTTP) running at ${handle.url}`);
        console.log("Press Ctrl+C to stop.");
        const shutdown = () => {
          void handle.close().finally(() => process.exit(0));
        };
        process.once("SIGINT", shutdown);
        process.once("SIGTERM", shutdown);
      } else {
        await startQakitMcpStdioServer(runtime);
      }
    });

  program
    .command("init")
    .description(
      "Scaffold a minimal runnable qakit workspace (config, $data, YAML test, JSON suite)",
    )
    .option("-d, --dir <path>", "Target directory", ".")
    .option("-f, --force", "Overwrite existing scaffold files", false)
    .option(
      "--with <modules>",
      "Comma-separated optional plugins/DBs to pre-wire (perf,security,mobile,postgres,mysql,mssql,oracle,mongodb)",
    )
    .action(async (opts: { dir: string; force: boolean; with?: string }) => {
      const root = path.resolve(opts.dir);
      const selected = new Set(
        (opts.with ?? "")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      );
      const imports: string[] = ['import { defineConfig } from "@qakit-pw/core";'];
      const pluginsList: string[] = [];
      const installPackages: string[] = [];
      if (selected.has("perf")) {
        imports.push('import { perfPlugin } from "@qakit-pw/perf";');
        pluginsList.push("perfPlugin()");
        installPackages.push("@qakit-pw/perf");
      }
      if (selected.has("security")) {
        imports.push('import { securityPlugin } from "@qakit-pw/security";');
        pluginsList.push("securityPlugin()");
        installPackages.push("@qakit-pw/security");
      }
      if (selected.has("mobile")) {
        imports.push('import { mobilePlugin } from "@qakit-pw/mobile";');
        pluginsList.push('mobilePlugin({ serverUrl: "http://127.0.0.1:4723" })');
        installPackages.push("@qakit-pw/mobile");
      }
      for (const dbMod of ["postgres", "mysql", "mssql", "oracle", "mongodb"]) {
        if (selected.has(dbMod)) installPackages.push(`@qakit-pw/db-${dbMod}`);
      }
      const configContent = [
        ...imports,
        "",
        "export default defineConfig({",
        "  apps: {",
        "    web: {",
        '      baseUrl: "https://example.com",',
        '      description: "Primary web application",',
        "    },",
        "  },",
        ...(pluginsList.length > 0 ? [`  plugins: [${pluginsList.join(", ")}],`] : []),
        "});",
        "",
      ].join("\n");
      const files: Array<{ rel: string; content: string }> = [
        {
          rel: "qakit.config.ts",
          content: configContent,
        },
        {
          rel: ".env.example",
          content: `# Copy to .env and reference as $env.APP_BASE_URL in YAML steps\nAPP_BASE_URL=https://example.com\n`,
        },
        {
          rel: ".qakit/schemas/qakit.test.schema.json",
          content: `${JSON.stringify(exportYamlTestCaseJsonSchema(), null, 2)}\n`,
        },
        {
          rel: ".qakit/schemas/qakit.suite.schema.json",
          content: `${JSON.stringify(exportJsonSuiteJsonSchema(), null, 2)}\n`,
        },
        {
          rel: "data/example.data.ts",
          content: `export default () => ({\n  expectedHeading: "Example Domain",\n});\n`,
        },
        {
          rel: "tests/smoke/example.yaml",
          content: `# yaml-language-server: $schema=../../.qakit/schemas/qakit.test.schema.json\nname: "Example home page check"\napp: "web"\ndata: "../../data/example.data.ts"\ntags: ["smoke"]\nsteps:\n  - name: "Open home page"\n    action: "ui.goto"\n    with:\n      url: "/"\n  - name: "Verify heading"\n    action: "ui.assertText"\n    with:\n      selector: "h1"\n      expected: "$data.expectedHeading"\n`,
        },
        {
          rel: "suites/smoke.suite.json",
          content: `${JSON.stringify({ $schema: "../.qakit/schemas/qakit.suite.schema.json", name: "Smoke Suite", workers: 2, retries: 0, tests: ["../tests/smoke/example.yaml"] }, null, 2)}\n`,
        },
        ...(selected.has("perf")
          ? [
              {
                rel: "tests/perf/web-vitals.yaml",
                content: `# yaml-language-server: $schema=../../.qakit/schemas/qakit.test.schema.json\nname: "Web Vitals budget check"\napp: "web"\ntags: ["perf"]\nsteps:\n  - name: "Open home page"\n    action: "ui.goto"\n    with:\n      url: "/"\n  - name: "Measure home page vitals"\n    action: "perf.webVitals"\n    with:\n      maxLcpMs: 3000\n`,
              },
            ]
          : []),
        ...(selected.has("security")
          ? [
              {
                rel: "tests/security/headers-audit.yaml",
                content: `# yaml-language-server: $schema=../../.qakit/schemas/qakit.test.schema.json\nname: "Security headers baseline"\napp: "web"\ntags: ["security"]\nsteps:\n  - name: "Check HTTP security headers"\n    action: "security.auditHeaders"\n    with:\n      path: "/"\n`,
              },
            ]
          : []),
        ...(selected.has("mobile")
          ? [
              {
                rel: "tests/mobile/app-smoke.yaml",
                content: `# yaml-language-server: $schema=../../.qakit/schemas/qakit.test.schema.json\nname: "Mobile Appium smoke"\napp: "web"\ntags: ["mobile"]\nsteps:\n  - name: "Start Appium session"\n    action: "mobile.startSession"\n    with:\n      platformName: "Android"\n      deviceName: "emulator-5554"\n  - name: "Close session"\n    action: "mobile.closeSession"\n`,
              },
            ]
          : []),
      ];

      for (const f of files) {
        const dest = path.join(root, f.rel);
        const exists = await fs
          .access(dest)
          .then(() => true)
          .catch(() => false);
        if (exists && !opts.force) {
          console.log(`SKIP (exists): ${f.rel}`);
          continue;
        }
        await fs.mkdir(path.dirname(dest), { recursive: true });
        await fs.writeFile(dest, f.content, "utf8");
        console.log(`CREATED: ${f.rel}`);
      }
      const pkgPath = path.join(root, "package.json");
      const pkgExists = await fs
        .access(pkgPath)
        .then(() => true)
        .catch(() => false);
      if (!pkgExists || opts.force) {
        const deps: Record<string, string> = {
          "qakit-pw": "^0.3.0",
          "@qakit-pw/core": "^0.3.0",
        };
        for (const pkg of installPackages) deps[pkg] = "^0.3.0";
        const pkgJson = {
          name:
            path
              .basename(root)
              .toLowerCase()
              .replace(/[^a-z0-9-_]+/g, "-")
              .replace(/^[-_]+/, "") || "qakit-tests",
          private: true,
          type: "module",
          scripts: {
            studio: "qakit studio",
            test: "qakit run suites/smoke.suite.json",
          },
          devDependencies: deps,
        };
        await fs.mkdir(root, { recursive: true });
        await fs.writeFile(pkgPath, `${JSON.stringify(pkgJson, null, 2)}\n`, "utf8");
        console.log("CREATED: package.json");
      }
      if (installPackages.length > 0) {
        console.log(`\nInstall dependencies: npm install (includes ${installPackages.join(", ")})`);
      } else {
        console.log("\nInstall dependencies: npm install");
      }
      console.log(
        "Next: run `npx qakit-pw studio` (or `npx qakit-pw run tests/smoke/example.yaml`).",
      );
    });

  program
    .command("studio")
    .description("Launch the Local Visual Test Studio web app")
    .option("-c, --config <path>", "Path to qakit.config.{ts,js,mjs} (auto-discovered if omitted)")
    .option("-p, --port <port>", "Local port (default 4320)", (val) => {
      const parsed = Number.parseInt(val, 10);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
        throw new Error("--port must be an integer between 0 and 65535.");
      }
      return parsed;
    })
    .option("--no-open", "Do not automatically open Studio in the browser")
    .action(async (opts: { config?: string; port?: number; open?: boolean }) => {
      const runtime = await resolveRuntime(opts.config);
      const handle = await startStudioServer(runtime, { port: opts.port });
      console.log(`qakit studio running at ${handle.url}`);
      console.log("Press Ctrl+C to stop.");
      if (opts.open !== false) {
        openBrowserUrl(handle.url);
      }
      const shutdown = () => {
        void handle.close().finally(() => process.exit(0));
      };
      process.once("SIGINT", shutdown);
      process.once("SIGTERM", shutdown);
    });

  program
    .command("record [url]")
    .description("Launch Playwright Codegen to record browser interactions")
    .option("-b, --browser <engine>", "Browser engine: chromium | firefox | webkit", "chromium")
    .action(async (url = "https://example.com", opts: { browser: string }) => {
      const req = createRequire(import.meta.url);
      const pwPkg = req.resolve("playwright/package.json");
      const pwCli = path.join(path.dirname(pwPkg), "cli.js");
      await new Promise<void>((resolve, reject) => {
        const child = execFile(
          process.execPath,
          [pwCli, "codegen", `--browser=${opts.browser}`, url],
          (err) => {
            if (err) reject(err);
            else resolve();
          },
        );
        child.stdout?.pipe(process.stdout);
        child.stderr?.pipe(process.stderr);
      });
    });

  program
    .command("show-trace <zipPath>")
    .description("Open a Playwright trace .zip archive in Playwright Trace Viewer")
    .action(async (zipPath: string) => {
      const absZip = path.resolve(zipPath);
      await fs.access(absZip);
      const req = createRequire(import.meta.url);
      const pwPkg = req.resolve("playwright/package.json");
      const pwCli = path.join(path.dirname(pwPkg), "cli.js");
      await new Promise<void>((resolve, reject) => {
        const child = execFile(process.execPath, [pwCli, "show-trace", absZip], (err) => {
          if (err) reject(err);
          else resolve();
        });
        child.stdout?.pipe(process.stdout);
        child.stderr?.pipe(process.stderr);
      });
    });

  program
    .command("report [resultsDir]")
    .description(
      "Serve an Allure results directory via Allure CLI (default: .qakit/allure-results)",
    )
    .action(async (resultsDir = ".qakit/allure-results") => {
      const absDir = path.resolve(resultsDir);
      await fs.access(absDir);
      let cliScript: string | undefined;
      try {
        const req = createRequire(import.meta.url);
        const allureMain = req.resolve("allure");
        cliScript = path.resolve(path.dirname(allureMain), "..", "cli.js");
      } catch {
        // Fallback to npx-cli.js
      }
      const args = cliScript
        ? [cliScript, "serve", absDir]
        : [
            path.join(
              path.dirname(process.execPath),
              process.platform === "win32" ? "node_modules" : "../lib/node_modules",
              "npm",
              "bin",
              "npx-cli.js",
            ),
            "--yes",
            "allure",
            "serve",
            absDir,
          ];
      await new Promise<void>((resolve, reject) => {
        const child = execFile(process.execPath, args, (err) => {
          if (err) reject(err);
          else resolve();
        });
        child.stdout?.pipe(process.stdout);
        child.stderr?.pipe(process.stderr);
      });
    });

  program
    .command("add-action <appId> <actionName>")
    .description("Scaffold a new App-scoped custom action with Zod input schema")
    .option("-d, --dir <path>", "Output directory for action file", "actions")
    .option("--force", "Overwrite existing action file", false)
    .action(async (appId: string, actionName: string, opts: { dir: string; force: boolean }) => {
      if (!/^[a-zA-Z0-9_-]+$/.test(appId) || !/^[a-zA-Z0-9_-]+$/.test(actionName)) {
        throw new Error(
          'appId and actionName may only contain letters, numbers, hyphens, and underscores (e.g. "storefront" "checkout").',
        );
      }
      const root = path.resolve(opts.dir);
      const fileName = `${appId}.${actionName}.action.ts`;
      const dest = resolveSafePath(root, fileName);
      const exists = await fs
        .access(dest)
        .then(() => true)
        .catch(() => false);
      if (exists && !opts.force) {
        throw new Error(`Action file already exists: ${dest}. Pass --force to overwrite.`);
      }
      const rawExport = `${appId}_${actionName}_action`.replace(/[^a-zA-Z0-9_]/g, "_");
      const exportName = /^[0-9]/.test(rawExport) ? `_${rawExport}` : rawExport;
      const content = `import { defineAction } from "@qakit-pw/core";
import { z } from "zod";

export const ${exportName} = defineAction({
  id: "${appId}.${actionName}",
  scope: "${appId}",
  description: "Custom ${appId} action: ${actionName}",
  inputSchema: z.object({
    value: z.string().min(1).describe("Input value"),
  }),
  async run(ctx, input) {
    if (!ctx.ui) {
      throw new Error("UI session is not active for ${appId}.${actionName}");
    }
    ctx.logger.info("Running ${appId}.${actionName}", { value: input.value });
    return { ok: true, value: input.value };
  },
});
`;
      await fs.mkdir(path.dirname(dest), { recursive: true });
      await fs.writeFile(dest, content, "utf8");
      console.log(`CREATED ACTION: ${dest}`);
      console.log(
        `Hint: import { ${exportName} } in qakit.config.ts and add it to the "actions" array.`,
      );
    });

  program
    .command("schema")
    .description("Export JSON Schemas for VS Code / Cursor YAML & Suite autocomplete")
    .option("-d, --dir <path>", "Output directory for JSON schemas", ".qakit/schemas")
    .action(async (opts: { dir: string }) => {
      const outDir = path.resolve(opts.dir);
      await fs.mkdir(outDir, { recursive: true });
      const testSchemaPath = path.join(outDir, "qakit.test.schema.json");
      const suiteSchemaPath = path.join(outDir, "qakit.suite.schema.json");
      await fs.writeFile(
        testSchemaPath,
        `${JSON.stringify(exportYamlTestCaseJsonSchema(), null, 2)}\n`,
        "utf8",
      );
      await fs.writeFile(
        suiteSchemaPath,
        `${JSON.stringify(exportJsonSuiteJsonSchema(), null, 2)}\n`,
        "utf8",
      );
      console.log(`SCHEMA WRITTEN: ${testSchemaPath}`);
      console.log(`SCHEMA WRITTEN: ${suiteSchemaPath}`);
    });

  program
    .command("doctor")
    .description("Verify Node.js, Playwright browsers, qakit.config.ts, and read-only DB health")
    .option("-c, --config <path>", "Path to qakit.config.ts", "qakit.config.ts")
    .action(async (opts: { config: string }) => {
      let hasFailure = false;
      const [major, minor] = process.versions.node.split(".").map((n) => Number.parseInt(n, 10));
      if ((major ?? 0) > 22 || ((major ?? 0) === 22 && (minor ?? 0) >= 5)) {
        console.log(`[OK] Node.js v${process.versions.node} (>= 22.5.0)`);
      } else {
        hasFailure = true;
        console.log(`[FAIL] Node.js v${process.versions.node} — qakit requires Node.js >= 22.5.0.`);
      }

      try {
        const execPath = getPlaywrightExecutablePath("chromium");
        await fs.access(execPath);
        console.log(`[OK] Playwright Chromium ready (${execPath})`);
      } catch {
        hasFailure = true;
        console.log(
          '[FAIL] Playwright Chromium binary missing. Fix: run "npx playwright install chromium".',
        );
      }

      try {
        const runtime = await resolveRuntime(opts.config);
        const appIds = Object.keys(runtime.config.apps);
        console.log(
          `[OK] Config loaded (${runtime.configPath}) — ${appIds.length} app(s): ${appIds.join(", ")}, ${runtime.registry.getAll().length} actions`,
        );
        for (const appId of appIds) {
          const db = runtime.createDbAdapterForApp(appId);
          if (!db) continue;
          try {
            await db.queryAll("SELECT 1 AS ok");
            console.log(`[OK] Read-only DB connection healthy for app "${appId}"`);
          } catch (err) {
            hasFailure = true;
            console.log(
              `[FAIL] DB check failed for app "${appId}": ${err instanceof Error ? err.message : String(err)}`,
            );
          } finally {
            await db.close();
          }
        }
      } catch (err) {
        console.log(
          `[WARN] Config not loaded (${opts.config}): ${err instanceof Error ? err.message : String(err)}`,
        );
      }

      const [k6Ok, nucleiOk, appiumOk] = await Promise.all([
        checkCommandAvailable("k6"),
        checkCommandAvailable("nuclei"),
        checkCommandAvailable("appium"),
      ]);
      console.log(
        `[INFO] Optional plugin binaries: k6=${k6Ok ? "available" : "not installed"}, nuclei=${nucleiOk ? "available" : "not installed"}, appium=${appiumOk ? "available" : "not installed"}`,
      );

      if (hasFailure) {
        process.exitCode = 1;
      }
    });

  return program;
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]!).toLowerCase() ===
    path.resolve(fileURLToPath(import.meta.url)).toLowerCase();

if (isMain) {
  createCliProgram()
    .parseAsync(process.argv)
    .catch((err) => {
      console.error(err instanceof Error ? err.message : String(err));
      process.exitCode = 1;
    });
}
