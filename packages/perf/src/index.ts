import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import {
  type ActionDefinition,
  assertAllowedTargetUrl,
  defineAction,
  QakitError,
  type QakitPlugin,
} from "@qakit/core";
import { z } from "zod";

const execFileAsync = promisify(execFile);

export interface K6LoadSummary {
  url: string;
  method: string;
  vus: number;
  durationSec: number;
  requests: number;
  p95Ms: number;
  avgMs: number;
  errorRate: number;
}

export interface LighthouseSummary {
  url: string;
  performanceScore: number;
  lcpMs?: number;
  cls?: number;
}

export interface PerfPluginOptions {
  /** Maximum virtual users permitted per k6 run (default: 50). */
  readonly maxVus?: number;
  /** Maximum load duration in seconds permitted per k6 run (default: 60). */
  readonly maxDurationSec?: number;
  /** Injectable k6 runner for deterministic testing without requiring k6 binary. */
  readonly runK6?: (args: {
    url: string;
    method: string;
    headers?: Record<string, string>;
    body?: string;
    vus: number;
    durationSec: number;
  }) => Promise<K6LoadSummary>;
  /** Injectable Lighthouse runner for deterministic testing. */
  readonly runLighthouse?: (args: { url: string }) => Promise<LighthouseSummary>;
}

async function defaultRunK6(args: {
  url: string;
  method: string;
  headers?: Record<string, string>;
  body?: string;
  vus: number;
  durationSec: number;
}): Promise<K6LoadSummary> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-k6-"));
  const scriptFile = path.join(tmpDir, "load.js");
  const summaryFile = path.join(tmpDir, "summary.json");
  const cfg = JSON.stringify({
    url: args.url,
    method: args.method,
    headers: args.headers ?? {},
    body: args.body ?? null,
    vus: args.vus,
    duration: `${args.durationSec}s`,
  });

  const script = `import http from "k6/http";
import { check } from "k6";
const CFG = ${cfg};
export const options = { vus: CFG.vus, duration: CFG.duration };
export default function () {
  const res = http.request(CFG.method, CFG.url, CFG.body, { headers: CFG.headers, redirects: 0 });
  check(res, { "status < 400": (r) => r.status >= 200 && r.status < 400 });
}
`;

  try {
    await fs.writeFile(scriptFile, script, "utf8");
    await execFileAsync("k6", ["run", "--quiet", "--summary-export", summaryFile, scriptFile], {
      shell: false,
      timeout: (args.durationSec + 30) * 1000,
      windowsHide: true,
    });
    const raw = JSON.parse(await fs.readFile(summaryFile, "utf8")) as {
      metrics?: {
        http_reqs?: { count?: number };
        http_req_duration?: { "p(95)"?: number; avg?: number };
        http_req_failed?: { value?: number };
      };
    };
    return {
      url: args.url,
      method: args.method,
      vus: args.vus,
      durationSec: args.durationSec,
      requests: raw.metrics?.http_reqs?.count ?? 0,
      p95Ms: Math.round((raw.metrics?.http_req_duration?.["p(95)"] ?? 0) * 100) / 100,
      avgMs: Math.round((raw.metrics?.http_req_duration?.avg ?? 0) * 100) / 100,
      errorRate: raw.metrics?.http_req_failed?.value ?? 0,
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT" || code === "EINVAL") {
      throw new QakitError({
        code: "CONFIG_ERROR",
        message: "k6 binary not found on PATH.",
        actionId: "perf.k6Load",
        hint: "Install Grafana k6 (https://k6.io/docs/get-started/installation/) and ensure `k6` is on PATH.",
        cause: err,
      });
    }
    throw err;
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

async function defaultRunLighthouse(args: { url: string }): Promise<LighthouseSummary> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-lh-"));
  const reportFile = path.join(tmpDir, "report.json");
  try {
    await execFileAsync(
      "lighthouse",
      [
        args.url,
        "--output=json",
        `--output-path=${reportFile}`,
        "--quiet",
        "--only-categories=performance",
        "--chrome-flags=--headless --no-sandbox",
      ],
      {
        shell: false,
        timeout: 90_000,
        windowsHide: true,
      },
    );
    const parsed = JSON.parse(await fs.readFile(reportFile, "utf8")) as {
      categories?: { performance?: { score?: number } };
      audits?: {
        "largest-contentful-paint"?: { numericValue?: number };
        "cumulative-layout-shift"?: { numericValue?: number };
      };
    };
    return {
      url: args.url,
      performanceScore: Math.round((parsed.categories?.performance?.score ?? 0) * 100),
      lcpMs: parsed.audits?.["largest-contentful-paint"]?.numericValue,
      cls: parsed.audits?.["cumulative-layout-shift"]?.numericValue,
    };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT" || code === "EINVAL") {
      throw new QakitError({
        code: "CONFIG_ERROR",
        message: "Lighthouse CLI not found or not executable directly via shell:false.",
        actionId: "perf.lighthouse",
        hint: "Install Lighthouse CLI globally (`npm i -g lighthouse`) or use `perf.webVitals` for zero-binary Playwright timing.",
        cause: err,
      });
    }
    throw err;
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Creates opt-in Performance Testing actions (`perf.webVitals`, `perf.k6Load`, `perf.lighthouse`).
 */
export function createPerfActions(options: PerfPluginOptions = {}): ActionDefinition[] {
  const maxVus = options.maxVus ?? 50;
  const maxDurationSec = options.maxDurationSec ?? 60;
  const runK6 = options.runK6 ?? defaultRunK6;
  const runLighthouse = options.runLighthouse ?? defaultRunLighthouse;

  const webVitals = defineAction({
    id: "perf.webVitals",
    scope: "global",
    capability: "perf",
    label: "Core Web Vitals (Playwright)",
    riskLevel: "safe",
    presets: {
      "Standard Web SLA": { maxTtfbMs: 500, maxFcpMs: 1800, maxLoadMs: 3000 },
      "Strict Fast Page": { maxTtfbMs: 250, maxFcpMs: 1000, maxLoadMs: 1800 },
    },
    description:
      "Measure Core Web Vitals & Navigation Timing (TTFB, FCP, DOMContentLoaded, Load) on the active Playwright page.",
    inputSchema: z.object({
      maxTtfbMs: z.number().positive().optional(),
      maxFcpMs: z.number().positive().optional(),
      maxLoadMs: z.number().positive().optional(),
    }),
    async run(ctx, input) {
      if (!ctx.ui) {
        throw new QakitError({
          code: "UI_ACTION_ERROR",
          message: "perf.webVitals requires an active Playwright UI page.",
          actionId: "perf.webVitals",
          hint: "Run `ui.goto` before calling `perf.webVitals`.",
        });
      }
      const metrics = await ctx.ui.page.evaluate(() => {
        const nav = performance.getEntriesByType("navigation")[0] as
          | PerformanceNavigationTiming
          | undefined;
        const fcp = performance.getEntriesByName("first-contentful-paint")[0];
        return {
          ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : 0,
          domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : 0,
          loadMs: nav ? Math.round(nav.loadEventEnd) : 0,
          fcpMs: fcp ? Math.round(fcp.startTime) : 0,
        };
      });

      const violations: string[] = [];
      if (input.maxTtfbMs !== undefined && metrics.ttfbMs > input.maxTtfbMs) {
        violations.push(`ttfbMs=${metrics.ttfbMs} > maxTtfbMs=${input.maxTtfbMs}`);
      }
      if (input.maxFcpMs !== undefined && metrics.fcpMs > input.maxFcpMs) {
        violations.push(`fcpMs=${metrics.fcpMs} > maxFcpMs=${input.maxFcpMs}`);
      }
      if (input.maxLoadMs !== undefined && metrics.loadMs > input.maxLoadMs) {
        violations.push(`loadMs=${metrics.loadMs} > maxLoadMs=${input.maxLoadMs}`);
      }
      if (violations.length > 0) {
        throw new Error(`perf.webVitals threshold breached: ${violations.join("; ")}`);
      }
      return metrics;
    },
  });

  const k6Load = defineAction({
    id: "perf.k6Load",
    scope: "global",
    capability: "perf",
    label: "k6 HTTP Load Test",
    riskLevel: "active",
    presets: {
      "Smoke Load (5 VUs · 5s)": {
        path: "/",
        method: "GET",
        vus: 5,
        durationSec: 5,
        maxP95Ms: 300,
        maxErrorRate: 0.01,
      },
      "API Burst (20 VUs · 15s)": {
        path: "/api/health",
        method: "GET",
        vus: 20,
        durationSec: 15,
        maxP95Ms: 250,
        maxErrorRate: 0.01,
      },
    },
    description:
      "Execute a Grafana k6 HTTP load test against an allowlisted app path with VU/duration safety caps and p95/errorRate assertions.",
    inputSchema: z.object({
      path: z.string().min(1).default("/"),
      method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"]).default("GET"),
      headers: z.record(z.string(), z.string()).optional(),
      body: z.string().optional(),
      vus: z.number().int().min(1).default(5),
      durationSec: z.number().int().min(1).default(5),
      maxP95Ms: z.number().positive().optional(),
      maxErrorRate: z.number().min(0).max(1).optional(),
    }),
    async run(ctx, input) {
      if (input.vus > maxVus) {
        throw new Error(
          `perf.k6Load safety cap: vus (${input.vus}) exceeds configured maxVus (${maxVus}).`,
        );
      }
      if (input.durationSec > maxDurationSec) {
        throw new Error(
          `perf.k6Load safety cap: durationSec (${input.durationSec}) exceeds configured maxDurationSec (${maxDurationSec}).`,
        );
      }
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const summary = await runK6({
        url: targetUrl,
        method: input.method,
        headers: input.headers,
        body: input.body,
        vus: input.vus,
        durationSec: input.durationSec,
      });

      const violations: string[] = [];
      if (input.maxP95Ms !== undefined && summary.p95Ms > input.maxP95Ms) {
        violations.push(`p95Ms=${summary.p95Ms} > maxP95Ms=${input.maxP95Ms}`);
      }
      if (input.maxErrorRate !== undefined && summary.errorRate > input.maxErrorRate) {
        violations.push(`errorRate=${summary.errorRate} > maxErrorRate=${input.maxErrorRate}`);
      }
      if (violations.length > 0) {
        throw new Error(`perf.k6Load threshold breached: ${violations.join("; ")}`);
      }
      return summary;
    },
  });

  const lighthouse = defineAction({
    id: "perf.lighthouse",
    scope: "global",
    capability: "perf",
    label: "Lighthouse Performance Audit",
    riskLevel: "active",
    presets: {
      "Baseline (>= 70)": { path: "/", minPerformanceScore: 70 },
      "Strict (>= 90)": { path: "/", minPerformanceScore: 90 },
    },
    description:
      "Run a Lighthouse performance audit against an allowlisted app path and assert minimum score.",
    inputSchema: z.object({
      path: z.string().min(1).default("/"),
      minPerformanceScore: z.number().min(0).max(100).default(70),
    }),
    async run(ctx, input) {
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const summary = await runLighthouse({ url: targetUrl });
      if (summary.performanceScore < input.minPerformanceScore) {
        throw new Error(
          `perf.lighthouse score ${summary.performanceScore} is below minPerformanceScore ${input.minPerformanceScore}.`,
        );
      }
      return summary;
    },
  });

  return [webVitals, k6Load, lighthouse];
}

export const perfActions: ActionDefinition[] = createPerfActions();

export function perfPlugin(options: PerfPluginOptions = {}): QakitPlugin {
  return {
    id: "@qakit/perf",
    capability: "perf",
    version: "0.2.0",
    actions: createPerfActions(options),
  };
}
