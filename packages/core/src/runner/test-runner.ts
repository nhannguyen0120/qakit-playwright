import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type { Browser } from "playwright";
import { inferActionCapability } from "../actions/registry.js";
import type {
  ActionContext,
  CapabilityId,
  DbAdapter,
  StepReportPayload,
  UiAdapter,
} from "../actions/types.js";
import { PlaywrightApiAdapter } from "../adapters/api-adapter.js";
import {
  type BrowserEngineName,
  launchPlaywrightSession,
  type ManagedBrowserSession,
} from "../adapters/ui-adapter.js";
import type { LoadedQakitRuntime } from "../config.js";
import { loadDataModule } from "../data/loader.js";
import { resolveTemplateValue } from "../data/resolver.js";
import { QakitError, type QakitErrorCode, wrapError } from "../errors.js";
import { resolveLimits } from "../limits.js";
import { QakitLogger } from "../logger.js";
import { redactSecrets } from "../security/secret-redactor.js";
import { loadYamlTestAsset } from "../spec/parser.js";
import type { YamlStep, YamlTestCase } from "../spec/schemas.js";
import type { RunEventListener } from "./events.js";

export type TraceMode = "off" | "on" | "retain-on-failure";

export interface StepResult {
  readonly index: number;
  readonly name?: string;
  readonly action: string;
  readonly capability?: CapabilityId;
  readonly phase?: "beforeSteps" | "steps" | "afterSteps";
  readonly status: "passed" | "failed" | "skipped";
  readonly startedAt?: number;
  readonly durationMs: number;
  readonly input: Record<string, unknown>;
  readonly output?: unknown;
  readonly screenshotPath?: string;
  readonly report?: StepReportPayload;
  readonly error?: string;
  readonly errorCode?: QakitErrorCode;
}

export interface TestArtifacts {
  readonly screenshotPath?: string;
  readonly tracePath?: string;
}

export interface TestRunResult {
  readonly name: string;
  readonly app: string;
  readonly filePath: string;
  readonly workerId: string;
  readonly sessionId: string;
  readonly runId?: string;
  readonly status: "passed" | "failed" | "skipped";
  readonly startedAt?: number;
  readonly durationMs: number;
  readonly beforeSteps?: StepResult[];
  readonly steps: StepResult[];
  readonly afterSteps?: StepResult[];
  readonly artifacts?: TestArtifacts;
}

export interface RunTestOptions {
  readonly env?: string;
  readonly headed?: boolean;
  readonly slowMo?: number;
  readonly browserType?: BrowserEngineName;
  readonly workerId?: string;
  readonly sessionId?: string;
  readonly runId?: string;
  readonly logger?: QakitLogger;
  readonly screenshotOnFailure?: boolean;
  /** Capture a screenshot after every UI step for detailed visual step evidence. */
  readonly screenshotEveryStep?: boolean;
  readonly trace?: TraceMode;
  readonly artifactsDir?: string;
  readonly onEvent?: RunEventListener;
  /** Optional worker-scoped Browser reused across tests (only BrowserContext is closed). */
  readonly sharedBrowser?: Browser;
  /** Lazily launched only when a UI action is needed unless explicitly forced. */
  readonly launchBrowser?: boolean;
  /** Optional injected UI adapter (e.g. for unit tests or live MCP sessions). */
  readonly uiAdapter?: UiAdapter;
  /** Data-driven row context bound to `$row` / `$rowIndex`. */
  readonly row?: unknown;
  readonly rowIndex?: number;
  /** Optional step range (0-based) for step-only or run-up-to-step debugging in Studio. */
  readonly stepRange?: { readonly from?: number; readonly to?: number };
  /** Optional AbortSignal to cancel an in-flight test run cleanly. */
  readonly signal?: AbortSignal;
  /** Pre-loaded `$data` module (avoids reloading per data-driven row). */
  readonly preloadedData?: Record<string, unknown>;
  /** Execution origin for safety limit resolution (MCP keeps defaults unless allowForMcp is true). */
  readonly origin?: "cli" | "studio" | "mcp";
}

function sanitizeFileSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "test"
  );
}

export async function runTestCase(
  runtime: LoadedQakitRuntime,
  testCase: YamlTestCase,
  filePath: string,
  options: RunTestOptions = {},
): Promise<TestRunResult> {
  const startedAt = Date.now();
  const workerId = options.workerId ?? "worker-1";
  const sessionId = options.sessionId ?? crypto.randomUUID();
  const runId = options.runId ?? crypto.randomUUID();
  const logger = (options.logger ?? new QakitLogger("silent")).child({
    runId,
    layer: "core",
    workerId,
    sessionId,
    appId: testCase.app,
  });

  const appCfg = runtime.resolveAppConfig(testCase.app, options.env);
  if (!appCfg) {
    const knownApps = Object.keys(runtime.config.apps).join(", ");
    throw new QakitError({
      code: "CONFIG_ERROR",
      filePath,
      workerId,
      sessionId,
      message: `Unknown app "${testCase.app}". Known apps: ${knownApps}.`,
      hint: `Register "${testCase.app}" in qakit.config.ts.`,
    });
  }

  const envVars = runtime.resolveEnvVars(options.env);
  logger.info(`Starting test "${testCase.name}"`, { filePath, env: options.env ?? "default" });
  options.onEvent?.({
    type: "test:start",
    runId,
    name: testCase.name,
    app: testCase.app,
    filePath,
    workerId,
    sessionId,
  });

  if (testCase.skip) {
    const skippedResult: TestRunResult = {
      name: testCase.name,
      app: testCase.app,
      filePath,
      workerId,
      sessionId,
      runId,
      status: "skipped",
      durationMs: Date.now() - startedAt,
      beforeSteps: [],
      steps: [],
      afterSteps: [],
    };
    options.onEvent?.({
      type: "test:end",
      result: skippedResult,
    });
    return skippedResult;
  }

  const data =
    options.preloadedData ??
    (testCase.data ? await loadDataModule(runtime.workspaceRoot, testCase.data, filePath) : {});
  const vars: Record<string, unknown> = {};
  const api = new PlaywrightApiAdapter(appCfg.baseUrl, logger);

  const allDeclaredSteps = [
    ...(testCase.beforeSteps ?? []),
    ...testCase.steps,
    ...(testCase.afterSteps ?? []),
  ];
  const needsBrowser =
    options.launchBrowser ??
    (!options.uiAdapter &&
      allDeclaredSteps.some((s) => {
        if (s.disabled) return false;
        const def = runtime.registry.resolve(testCase.app, s.action);
        const cap = inferActionCapability(def);
        return (
          def.id.startsWith("ui.") ||
          def.id === "perf.webVitals" ||
          cap === "ui" ||
          cap === "domain"
        );
      }));

  let db: DbAdapter | undefined;
  let browserSession: ManagedBrowserSession | undefined;
  let ui: UiAdapter | undefined = options.uiAdapter;
  let tracingStarted = false;

  const beforeStepResults: StepResult[] = [];
  const stepResults: StepResult[] = [];
  const afterStepResults: StepResult[] = [];
  const collectedEnvSecrets = new Set<string>();
  let overallStatus: "passed" | "failed" = "passed";
  let screenshotPath: string | undefined;
  let tracePath: string | undefined;

  const resolvedLimits = resolveLimits(runtime.config.limits, {
    origin: options.origin ?? "cli",
  });

  const createCtx = (
    stepLogger: QakitLogger = logger,
    hooks?: {
      onScreenshot?: (p: string) => void;
      onReport?: (r: StepReportPayload) => void;
      stepIdx?: number;
      phase?: string;
    },
  ): ActionContext => ({
    appId: testCase.app,
    baseUrl: appCfg.baseUrl,
    workspaceRoot: runtime.workspaceRoot,
    workerId,
    sessionId,
    logger: stepLogger,
    ui,
    api,
    db,
    data,
    vars,
    limits: resolvedLimits,
    invoke: invokeAction,
    async attachScreenshot(name, pngBuffer) {
      await fs.mkdir(artifactsDir, { recursive: true });
      const safeName = sanitizeFileSlug(name || "screenshot");
      const fileName = `${artifactSlug}-${hooks?.phase ?? "step"}-${(hooks?.stepIdx ?? 0) + 1}-${safeName}.png`;
      const outPath = path.join(artifactsDir, fileName);
      await fs.writeFile(outPath, pngBuffer);
      hooks?.onScreenshot?.(outPath);
      return outPath;
    },
    async attachArtifact(name, content) {
      await fs.mkdir(artifactsDir, { recursive: true });
      const safeName = path.basename(name).replace(/[^a-zA-Z0-9._-]+/g, "-") || "artifact.txt";
      const outPath = path.join(artifactsDir, `${artifactSlug}-${safeName}`);
      await fs.writeFile(outPath, content);
      return outPath;
    },
    setStepReport(report) {
      hooks?.onReport?.(report);
    },
  });

  const invokeAction = async (
    actionId: string,
    rawInput: Record<string, unknown> = {},
  ): Promise<unknown> => {
    const actionDef = runtime.registry.resolve(testCase.app, actionId);
    const defaultWith = runtime.registry.getDefaultWith(testCase.app, actionId);
    const mergedInput = defaultWith ? { ...defaultWith, ...rawInput } : rawInput;
    const parsedInput = actionDef.inputSchema.parse(mergedInput);
    const cap = inferActionCapability(actionDef);
    const childLogger = logger.child({
      layer: cap === "domain" || actionDef.scope !== "global" ? "plugin" : "core",
      capability: cap,
      actionId,
    });
    return actionDef.run(createCtx(childLogger), parsedInput);
  };

  const traceMode: TraceMode = options.trace ?? "off";
  const artifactsDir = options.artifactsDir ?? ".qakit/artifacts";
  const artifactSlug = `${sanitizeFileSlug(testCase.name)}-${sessionId.slice(0, 8)}`;

  const executeStepList = async (
    steps: readonly YamlStep[],
    phase: "beforeSteps" | "steps" | "afterSteps",
    collector: StepResult[],
    stopOnError: boolean,
  ): Promise<boolean> => {
    let phasePassed = true;
    for (let i = 0; i < steps.length; i++) {
      const step = steps[i]!;
      const stepStart = Date.now();
      let resolvedInput: Record<string, unknown> = {};

      let stepCapability: CapabilityId | undefined;
      if (phase !== "afterSteps" && options.signal?.aborted) {
        throw new Error("Run cancelled by user.");
      }
      const outOfRange =
        phase === "steps" &&
        options.stepRange &&
        ((options.stepRange.from !== undefined && i < options.stepRange.from) ||
          (options.stepRange.to !== undefined && i > options.stepRange.to));
      if (step.disabled || outOfRange || (testCase.skip && phase !== "afterSteps")) {
        collector.push({
          index: i,
          ...(step.name ? { name: step.name } : {}),
          action: step.action,
          phase,
          status: "skipped",
          durationMs: 0,
          input: {},
        });
        continue;
      }
      try {
        const actionDef = runtime.registry.resolve(testCase.app, step.action);
        stepCapability = inferActionCapability(actionDef);
      } catch {
        // Resolved & reported inside try block
      }

      options.onEvent?.({
        type: "step:start",
        runId,
        testName: testCase.name,
        workerId,
        sessionId,
        stepIndex: i,
        action: step.action,
        capability: stepCapability,
        phase,
      });

      let stepScreenshotPath: string | undefined;
      let stepReport: StepReportPayload | undefined;

      try {
        const location = { filePath, stepIndex: i, actionId: step.action };
        const rawResolved = resolveTemplateValue(
          step.with ?? {},
          {
            data,
            vars,
            env: envVars,
            row: options.row,
            rowIndex: options.rowIndex,
            collectedEnvSecrets,
          },
          location,
        ) as Record<string, unknown>;

        const actionDef = runtime.registry.resolve(testCase.app, step.action);
        stepCapability = inferActionCapability(actionDef);
        const domainDefaults = runtime.registry.getDefaultWith(testCase.app, step.action);
        resolvedInput = domainDefaults ? { ...domainDefaults, ...rawResolved } : rawResolved;

        const validation = actionDef.inputSchema.safeParse(resolvedInput);
        if (!validation.success) {
          const issues = validation.error.issues
            .map((iss) => `${iss.path.join(".") || "(input)"}: ${iss.message}`)
            .join("; ");
          throw new QakitError({
            code: "VALIDATION_ERROR",
            filePath,
            stepIndex: i,
            actionId: step.action,
            workerId,
            sessionId,
            message: `Invalid input: ${issues}`,
            hint: `Check parameter names and types via "qakit list-actions --app ${testCase.app}".`,
          });
        }

        const stepLogger = logger.child({
          layer: stepCapability === "domain" || actionDef.scope !== "global" ? "plugin" : "core",
          capability: stepCapability,
          actionId: step.action,
          stepIndex: i,
        });
        stepLogger.debug(`${phase} #${i + 1} ${step.action}`, {
          input: redactSecrets(resolvedInput, collectedEnvSecrets),
        });

        const stepCtx = createCtx(stepLogger, {
          phase,
          stepIdx: i,
          onScreenshot: (p) => {
            stepScreenshotPath = p;
          },
          onReport: (r) => {
            stepReport = r;
          },
        });
        const maxAttempts = (step.retry ?? 0) + 1;
        let output: unknown;
        let lastRunErr: unknown;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            if (step.timeoutMs) {
              let timer: NodeJS.Timeout | undefined;
              output = await Promise.race([
                actionDef.run(stepCtx, validation.data),
                new Promise<never>((_resolve, reject) => {
                  timer = setTimeout(
                    () =>
                      reject(
                        new Error(`Step "${step.action}" timed out after ${step.timeoutMs}ms.`),
                      ),
                    step.timeoutMs,
                  );
                }),
              ]).finally(() => {
                if (timer) clearTimeout(timer);
              });
            } else {
              output = await actionDef.run(stepCtx, validation.data);
            }
            lastRunErr = undefined;
            break;
          } catch (attemptErr) {
            lastRunErr = attemptErr;
            if (attempt < maxAttempts) {
              await new Promise((r) => setTimeout(r, step.retryDelayMs ?? 250));
            }
          }
        }
        if (lastRunErr !== undefined) {
          throw lastRunErr;
        }
        if (step.saveAs) {
          vars[step.saveAs] = output;
        }

        const durationMs = Date.now() - stepStart;
        if (options.screenshotEveryStep && ui && !stepScreenshotPath) {
          try {
            stepScreenshotPath = await ui.screenshot(
              path.join(artifactsDir, `${artifactSlug}-${phase}-${i + 1}.png`),
              false,
            );
          } catch {
            // Best-effort step evidence screenshot
          }
        }
        const stepRes: StepResult = {
          index: i,
          name: step.name,
          action: step.action,
          capability: stepCapability,
          phase,
          status: "passed",
          startedAt: stepStart,
          durationMs,
          input: redactSecrets(resolvedInput, collectedEnvSecrets),
          output: redactSecrets(output, collectedEnvSecrets),
          ...(stepScreenshotPath ? { screenshotPath: stepScreenshotPath } : {}),
          ...(stepReport ? { report: redactSecrets(stepReport, collectedEnvSecrets) } : {}),
        };
        collector.push(stepRes);
        options.onEvent?.({
          type: "step:end",
          runId,
          testName: testCase.name,
          workerId,
          sessionId,
          capability: stepCapability,
          phase,
          step: stepRes,
        });
      } catch (err) {
        phasePassed = false;
        const wrapped = wrapError(err, {
          code: step.action.startsWith("ui.")
            ? "UI_ACTION_ERROR"
            : step.action.startsWith("api.")
              ? "API_ACTION_ERROR"
              : step.action.startsWith("db.")
                ? "DB_ACTION_ERROR"
                : "UI_ACTION_ERROR",
          filePath,
          stepIndex: i,
          actionId: step.action,
          workerId,
          sessionId,
        });

        const safeErrorMsg = redactSecrets(wrapped.message, collectedEnvSecrets);
        const durationMs = Date.now() - stepStart;
        logger.error(`FAIL ${phase} #${i + 1} ${step.action} (${durationMs}ms)`, {
          code: wrapped.code,
          error: safeErrorMsg,
        });
        const stepRes: StepResult = {
          index: i,
          name: step.name,
          action: step.action,
          capability: stepCapability,
          phase,
          status: "failed",
          startedAt: stepStart,
          durationMs,
          input: redactSecrets(resolvedInput, collectedEnvSecrets),
          ...(stepScreenshotPath ? { screenshotPath: stepScreenshotPath } : {}),
          ...(stepReport ? { report: redactSecrets(stepReport, collectedEnvSecrets) } : {}),
          error: safeErrorMsg,
          errorCode: wrapped.code,
        };
        collector.push(stepRes);
        options.onEvent?.({
          type: "step:end",
          runId,
          testName: testCase.name,
          workerId,
          sessionId,
          capability: stepCapability,
          phase,
          step: stepRes,
        });
        if (stopOnError && !step.continueOnError) break;
      }
    }
    return phasePassed;
  };

  try {
    db = runtime.createDbAdapterForApp(testCase.app, options.env);
    if (needsBrowser && !ui) {
      browserSession = await launchPlaywrightSession(appCfg.baseUrl, {
        browserType: options.browserType,
        headed: options.headed,
        slowMo: options.slowMo,
        workspaceRoot: runtime.workspaceRoot,
        contextConfig: appCfg.context,
        sharedBrowser: options.sharedBrowser,
        logger,
      });
      ui = browserSession.ui;
    }

    if (ui && (traceMode === "on" || traceMode === "retain-on-failure")) {
      await ui.startTracing({ screenshots: true, snapshots: true });
      tracingStarted = true;
    }

    let beforePassed = true;
    if (testCase.beforeSteps && testCase.beforeSteps.length > 0) {
      beforePassed = await executeStepList(
        testCase.beforeSteps,
        "beforeSteps",
        beforeStepResults,
        true,
      );
      if (!beforePassed) {
        overallStatus = "failed";
      }
    }

    if (beforePassed) {
      const mainPassed = await executeStepList(testCase.steps, "steps", stepResults, true);
      if (!mainPassed) {
        overallStatus = "failed";
      }
    }
  } finally {
    // Capture failure screenshot before teardown alters the page
    if (overallStatus === "failed" && ui && options.screenshotOnFailure) {
      try {
        screenshotPath = await ui.screenshot(path.join(artifactsDir, `${artifactSlug}.png`), true);
      } catch (err) {
        logger.warn("Failed to capture failure screenshot", {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    // Run guaranteed teardown afterSteps even when main steps failed
    if (testCase.afterSteps && testCase.afterSteps.length > 0) {
      const teardownPassed = await executeStepList(
        testCase.afterSteps,
        "afterSteps",
        afterStepResults,
        false,
      );
      if (!teardownPassed) {
        overallStatus = "failed";
      }
    }

    // Finalize Playwright tracing
    if (tracingStarted && ui) {
      const shouldSaveTrace =
        traceMode === "on" || (traceMode === "retain-on-failure" && overallStatus === "failed");
      try {
        if (shouldSaveTrace) {
          tracePath = await ui.stopTracing(path.join(artifactsDir, `${artifactSlug}.zip`));
        } else {
          await ui.context.tracing.stop();
        }
      } catch (err) {
        logger.warn("Failed to finalize Playwright trace", {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }

    await Promise.allSettled([api.dispose(), db?.close(), browserSession?.close()]);
  }

  const totalMs = Date.now() - startedAt;
  logger.info(`Finished test "${testCase.name}" [${overallStatus.toUpperCase()}] (${totalMs}ms)`);

  const result: TestRunResult = {
    name: testCase.name,
    app: testCase.app,
    filePath,
    workerId,
    sessionId,
    runId,
    status: overallStatus,
    startedAt,
    durationMs: totalMs,
    ...(beforeStepResults.length > 0 ? { beforeSteps: beforeStepResults } : {}),
    steps: stepResults,
    ...(afterStepResults.length > 0 ? { afterSteps: afterStepResults } : {}),
    ...(screenshotPath || tracePath ? { artifacts: { screenshotPath, tracePath } } : {}),
  };

  options.onEvent?.({ type: "test:end", result });
  return result;
}

export interface ExpandedDataDrivenCase {
  readonly testCase: YamlTestCase;
  readonly row?: unknown;
  readonly rowIndex?: number;
  readonly preloadedData?: Record<string, unknown>;
  /** Execution origin for safety limit resolution (MCP keeps defaults unless allowForMcp is true). */
  readonly origin?: "cli" | "studio" | "mcp";
}

function deriveRowLabel(row: unknown, index: number): string {
  if (row && typeof row === "object" && !Array.isArray(row)) {
    const rec = row as Record<string, unknown>;
    for (const key of ["name", "label", "id", "role", "email"] as const) {
      const candidate = rec[key];
      if (typeof candidate === "string" && candidate.trim().length > 0) {
        return candidate.trim();
      }
      if (typeof candidate === "number") {
        return String(candidate);
      }
    }
  }
  return `Row #${index + 1}`;
}

/**
 * Expands a test case with `forEach: "$data.<arrayPath>"` into individual row executions.
 * Returns a single-item array unchanged when `forEach` is not set.
 */
export async function expandDataDrivenTestCase(
  runtime: LoadedQakitRuntime,
  testCase: YamlTestCase,
  filePath: string,
): Promise<ExpandedDataDrivenCase[]> {
  if (!testCase.forEach) {
    return [{ testCase }];
  }
  if (!testCase.data) {
    throw new QakitError({
      code: "VALIDATION_ERROR",
      filePath,
      message: `Test "${testCase.name}" uses forEach "${testCase.forEach}" without a "data" file.`,
      hint: `Add "data: ./path/to/file.data.ts" to "${filePath}".`,
    });
  }
  const loadedData = await loadDataModule(runtime.workspaceRoot, testCase.data, filePath);
  const resolved = resolveTemplateValue(
    testCase.forEach,
    { data: loadedData, vars: {} },
    { filePath, stepIndex: 0, actionId: "forEach" },
  );
  if (!Array.isArray(resolved) || resolved.length === 0) {
    throw new QakitError({
      code: "VALIDATION_ERROR",
      filePath,
      message: `forEach "${testCase.forEach}" in "${testCase.name}" must resolve to a non-empty array.`,
      hint: `Ensure "${testCase.forEach}" exports an array with at least one row in "${testCase.data}".`,
    });
  }
  return resolved.map((row, idx) => ({
    testCase: {
      ...testCase,
      name: `${testCase.name} [${deriveRowLabel(row, idx)}]`,
    },
    row,
    rowIndex: idx,
    preloadedData: loadedData,
  }));
}

export async function runTestFile(
  runtime: LoadedQakitRuntime,
  targetPath: string,
  options: RunTestOptions & { caseIndex?: number } = {},
): Promise<TestRunResult> {
  const { filePath, testCases } = await loadYamlTestAsset(runtime.workspaceRoot, targetPath);
  const idx = options.caseIndex ?? 0;
  const target = testCases[idx];
  if (!target) {
    throw new QakitError({
      code: "VALIDATION_ERROR",
      filePath,
      message: `Case index ${idx} out of range (file has ${testCases.length} test case(s)).`,
    });
  }
  const expanded = await expandDataDrivenTestCase(runtime, target, filePath);
  const first = expanded[0]!;
  return runTestCase(runtime, first.testCase, filePath, {
    ...options,
    row: first.row,
    rowIndex: first.rowIndex,
    preloadedData: first.preloadedData,
  });
}

export async function runTestAssetFile(
  runtime: LoadedQakitRuntime,
  targetPath: string,
  options: RunTestOptions & { caseIndex?: number } = {},
): Promise<TestRunResult[]> {
  const { filePath, testCases } = await loadYamlTestAsset(runtime.workspaceRoot, targetPath);
  let selectedCases = testCases;
  if (options.caseIndex !== undefined) {
    const target = testCases[options.caseIndex];
    if (!target) {
      throw new QakitError({
        code: "VALIDATION_ERROR",
        filePath,
        message: `Case index ${options.caseIndex} out of range (file has ${testCases.length} test case(s)).`,
      });
    }
    selectedCases = [target];
  }
  const results: TestRunResult[] = [];
  for (const tc of selectedCases) {
    const expanded = await expandDataDrivenTestCase(runtime, tc, filePath);
    for (const item of expanded) {
      results.push(
        await runTestCase(runtime, item.testCase, filePath, {
          ...options,
          row: item.row,
          rowIndex: item.rowIndex,
          preloadedData: item.preloadedData,
        }),
      );
    }
  }
  return results;
}
