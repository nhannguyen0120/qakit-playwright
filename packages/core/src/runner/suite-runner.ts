import crypto from "node:crypto";
import path from "node:path";
import type { Browser } from "playwright";
import { launchSharedBrowser } from "../adapters/ui-adapter.js";
import type { LoadedQakitRuntime } from "../config.js";
import { loadJsonTestSuite, loadYamlTestAsset } from "../spec/parser.js";
import type { YamlTestCase } from "../spec/schemas.js";
import {
  expandDataDrivenTestCase,
  type RunTestOptions,
  runTestAssetFile,
  runTestCase,
  type TestRunResult,
} from "./test-runner.js";
import { runWorkerPool } from "./worker-pool.js";

export interface ShardSpec {
  /** 1-based shard index (e.g. 1 in 1/4). */
  readonly index: number;
  /** Total shard count (e.g. 4 in 1/4). */
  readonly total: number;
}

export interface SuiteRunResult {
  readonly runId?: string;
  readonly name: string;
  readonly filePath: string;
  readonly workers: number;
  readonly shard?: ShardSpec;
  readonly status: "passed" | "failed";
  readonly durationMs: number;
  readonly passedCount: number;
  readonly failedCount: number;
  readonly results: TestRunResult[];
}

export interface RunSuiteOptions extends RunTestOptions {
  /** Overrides `workers` in the JSON suite file when provided. */
  readonly workers?: number;
  /** Include only tests matching at least one of these tags. */
  readonly tags?: readonly string[];
  /** Exclude tests matching any of these tags. */
  readonly excludeTags?: readonly string[];
  /** Deterministic CI sharding (e.g. `{ index: 1, total: 4 }`). */
  readonly shard?: ShardSpec;
  /** Reuse one Playwright Browser process per worker slot (default: true). */
  readonly reuseWorkerBrowser?: boolean;
}

interface LoadedSuiteItem {
  readonly filePath: string;
  readonly testCase: YamlTestCase;
  readonly needsBrowser: boolean;
  readonly row?: unknown;
  readonly rowIndex?: number;
  readonly preloadedData?: Record<string, unknown>;
}

export function parseShardSpec(raw: string): ShardSpec {
  const match = /^(\d+)\/(\d+)$/.exec(raw.trim());
  if (!match) {
    throw new Error(`Invalid --shard "${raw}". Expected format "<index>/<total>" (e.g. "1/4").`);
  }
  const index = Number.parseInt(match[1]!, 10);
  const total = Number.parseInt(match[2]!, 10);
  if (total < 1 || index < 1 || index > total) {
    throw new Error(`Invalid --shard "${raw}": index must be between 1 and total (${total}).`);
  }
  return { index, total };
}

export async function runTestSuiteFile(
  runtime: LoadedQakitRuntime,
  suitePath: string,
  options: RunSuiteOptions = {},
): Promise<SuiteRunResult> {
  const startedAt = Date.now();
  const runId = options.runId ?? crypto.randomUUID();
  const { filePath, suite } = await loadJsonTestSuite(runtime.workspaceRoot, suitePath);
  const suiteDir = path.dirname(filePath);

  // Optional one-time suite setup (e.g. auth login + ui.saveStorageState reused by all workers)
  const setupResults: TestRunResult[] = [];
  if (suite.setup) {
    const setupPath = path.resolve(suiteDir, suite.setup);
    const ranSetup = await runTestAssetFile(runtime, setupPath, {
      ...options,
      runId,
      workerId: "setup",
    });
    setupResults.push(...ranSetup);
    if (ranSetup.some((r) => r.status !== "passed")) {
      const passedCount = setupResults.filter((r) => r.status === "passed").length;
      const failedCount = setupResults.length - passedCount;
      options.onEvent?.({
        type: "suite:start",
        runId,
        suiteName: suite.name,
        totalTests: setupResults.length,
        workers: 1,
      });
      const failedSuite: SuiteRunResult = {
        runId,
        name: suite.name,
        filePath,
        workers: 1,
        ...(options.shard ? { shard: options.shard } : {}),
        status: "failed",
        durationMs: Date.now() - startedAt,
        passedCount,
        failedCount,
        results: setupResults,
      };
      options.onEvent?.({ type: "suite:end", result: failedSuite });
      return failedSuite;
    }
  }

  // Pre-load YAML test assets (expanding multi-case & forEach data-driven cases)
  const loadedItems: LoadedSuiteItem[] = [];
  for (const relTestPath of suite.tests) {
    const candidatePath = path.resolve(suiteDir, relTestPath);
    const loaded = await loadYamlTestAsset(runtime.workspaceRoot, candidatePath);
    for (const rawCase of loaded.testCases) {
      const expanded = await expandDataDrivenTestCase(runtime, rawCase, loaded.filePath);
      for (const item of expanded) {
        const allSteps = [
          ...(item.testCase.beforeSteps ?? []),
          ...item.testCase.steps,
          ...(item.testCase.afterSteps ?? []),
        ];
        const needsBrowser =
          options.launchBrowser ??
          (!options.uiAdapter &&
            allSteps.some((s) => {
              const def = runtime.registry.resolve(item.testCase.app, s.action);
              return def.id.startsWith("ui.") || def.scope !== "global";
            }));
        loadedItems.push({
          filePath: loaded.filePath,
          testCase: item.testCase,
          needsBrowser,
          row: item.row,
          rowIndex: item.rowIndex,
          preloadedData: item.preloadedData,
        });
      }
    }
  }

  const includeTags = options.tags && options.tags.length > 0 ? options.tags : suite.tags;
  const excludeTags = options.excludeTags ?? [];

  let filtered = loadedItems.filter((item) => {
    const tcTags = item.testCase.tags ?? [];
    if (includeTags.length > 0 && !includeTags.some((t) => tcTags.includes(t))) {
      return false;
    }
    if (excludeTags.length > 0 && excludeTags.some((t) => tcTags.includes(t))) {
      return false;
    }
    return true;
  });

  if (options.shard) {
    const { index, total } = options.shard;
    filtered = filtered.filter((_item, idx) => idx % total === index - 1);
  }

  const effectiveWorkers = Math.max(1, options.workers ?? suite.workers ?? 1);
  const reuseBrowser = options.reuseWorkerBrowser !== false && !options.uiAdapter;
  const workerBrowsers = new Map<string, Browser>();

  options.onEvent?.({
    type: "suite:start",
    runId,
    suiteName: suite.name,
    totalTests: filtered.length,
    workers: effectiveWorkers,
  });

  let results: TestRunResult[] = [];
  try {
    results = await runWorkerPool<LoadedSuiteItem, TestRunResult>({
      items: filtered,
      workers: effectiveWorkers,
      stopOnFailure: suite.stopOnFailure,
      isFailure: (res) => res.status === "failed",
      task: async (item, slot) => {
        let sharedBrowser = options.sharedBrowser;
        if (!sharedBrowser && reuseBrowser && item.needsBrowser) {
          sharedBrowser = workerBrowsers.get(slot.workerId);
          if (!sharedBrowser?.isConnected()) {
            sharedBrowser = await launchSharedBrowser({
              browserType: options.browserType,
              headed: options.headed,
              slowMo: options.slowMo,
            });
            workerBrowsers.set(slot.workerId, sharedBrowser);
          }
        }

        let lastResult: TestRunResult | undefined;
        for (let attempt = 0; attempt <= suite.retries; attempt++) {
          lastResult = await runTestCase(runtime, item.testCase, item.filePath, {
            ...options,
            runId,
            sharedBrowser,
            workerId: slot.workerId,
            sessionId: `${slot.sessionId}${attempt > 0 ? `-retry${attempt}` : ""}`,
            row: item.row,
            rowIndex: item.rowIndex,
            preloadedData: item.preloadedData,
          });
          if (lastResult.status === "passed" || lastResult.status === "skipped") break;
        }
        return lastResult!;
      },
    });
  } finally {
    await Promise.allSettled(Array.from(workerBrowsers.values()).map((b) => b.close()));
  }

  if (suite.teardown) {
    const teardownPath = path.resolve(suiteDir, suite.teardown);
    const teardownResults = await runTestAssetFile(runtime, teardownPath, {
      ...options,
      runId,
      workerId: "teardown",
    });
    results.push(...teardownResults);
  }

  const passedCount = results.filter((r) => r.status === "passed").length;
  const failedCount = results.filter((r) => r.status === "failed").length;

  const suiteResult: SuiteRunResult = {
    runId,
    name: suite.name,
    filePath,
    workers: effectiveWorkers,
    ...(options.shard ? { shard: options.shard } : {}),
    status: failedCount === 0 ? "passed" : "failed",
    durationMs: Date.now() - startedAt,
    passedCount,
    failedCount,
    results,
  };

  options.onEvent?.({ type: "suite:end", result: suiteResult });
  return suiteResult;
}
