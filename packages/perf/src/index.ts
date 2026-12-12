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
} from "@qakit-pw/core";
import { z } from "zod";

const execFileAsync = promisify(execFile);

export interface K6LoadSummary {
  url: string;
  method: string;
  vus: number;
  durationSec: number;
  requests: number;
  p95Ms: number;
  p99Ms?: number;
  avgMs: number;
  rps?: number;
  errorRate: number;
}

export interface LighthouseSummary {
  url: string;
  performanceScore: number;
  accessibilityScore?: number;
  seoScore?: number;
  lcpMs?: number;
  cls?: number;
  tbtMs?: number;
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
    stages?: ReadonlyArray<{ duration: string; target: number }>;
  }) => Promise<K6LoadSummary>;
  /** Injectable Lighthouse runner for deterministic testing. */
  readonly runLighthouse?: (args: {
    url: string;
    formFactor?: "mobile" | "desktop";
  }) => Promise<LighthouseSummary>;
}

async function defaultRunK6(args: {
  url: string;
  method: string;
  headers?: Record<string, string>;
  body?: string;
  vus: number;
  durationSec: number;
  stages?: Array<{ duration: string; target: number }>;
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
    stages: args.stages ?? null,
  });

  const script = `import http from "k6/http";
import { check } from "k6";
const CFG = ${cfg};
export const options = CFG.stages && CFG.stages.length > 0
  ? { stages: CFG.stages }
  : { vus: CFG.vus, duration: CFG.duration };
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
        http_reqs?: { count?: number; rate?: number };
        http_req_duration?: { "p(95)"?: number; "p(99)"?: number; avg?: number };
        http_req_failed?: { value?: number };
      };
    };
    const p99Val = raw.metrics?.http_req_duration?.["p(99)"];
    const rpsVal = raw.metrics?.http_reqs?.rate;
    return {
      url: args.url,
      method: args.method,
      vus: args.vus,
      durationSec: args.durationSec,
      requests: raw.metrics?.http_reqs?.count ?? 0,
      p95Ms: Math.round((raw.metrics?.http_req_duration?.["p(95)"] ?? 0) * 100) / 100,
      ...(p99Val !== undefined ? { p99Ms: Math.round(p99Val * 100) / 100 } : {}),
      avgMs: Math.round((raw.metrics?.http_req_duration?.avg ?? 0) * 100) / 100,
      ...(rpsVal !== undefined ? { rps: Math.round(rpsVal * 100) / 100 } : {}),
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

async function defaultRunLighthouse(args: {
  url: string;
  formFactor?: "mobile" | "desktop";
}): Promise<LighthouseSummary> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-lh-"));
  const reportFile = path.join(tmpDir, "report.json");
  const formFactor = args.formFactor ?? "desktop";
  try {
    await execFileAsync(
      "lighthouse",
      [
        args.url,
        "--output=json",
        `--output-path=${reportFile}`,
        "--quiet",
        "--only-categories=performance,accessibility,seo",
        `--form-factor=${formFactor}`,
        ...(formFactor === "desktop" ? ["--screenEmulation.disabled"] : []),
        "--chrome-flags=--headless --no-sandbox",
      ],
      {
        shell: false,
        timeout: 90_000,
        windowsHide: true,
      },
    );
    const parsed = JSON.parse(await fs.readFile(reportFile, "utf8")) as {
      categories?: {
        performance?: { score?: number };
        accessibility?: { score?: number };
        seo?: { score?: number };
      };
      audits?: {
        "largest-contentful-paint"?: { numericValue?: number };
        "cumulative-layout-shift"?: { numericValue?: number };
        "total-blocking-time"?: { numericValue?: number };
      };
    };
    const accScore = parsed.categories?.accessibility?.score;
    const seoScore = parsed.categories?.seo?.score;
    return {
      url: args.url,
      performanceScore: Math.round((parsed.categories?.performance?.score ?? 0) * 100),
      ...(accScore !== undefined ? { accessibilityScore: Math.round(accScore * 100) } : {}),
      ...(seoScore !== undefined ? { seoScore: Math.round(seoScore * 100) } : {}),
      lcpMs: parsed.audits?.["largest-contentful-paint"]?.numericValue,
      cls: parsed.audits?.["cumulative-layout-shift"]?.numericValue,
      tbtMs: parsed.audits?.["total-blocking-time"]?.numericValue,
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
      "Standard Web SLA": {
        maxTtfbMs: 500,
        maxFcpMs: 1800,
        maxLcpMs: 2500,
        maxCls: 0.1,
        maxLoadMs: 3000,
      },
      "Strict Fast Page": {
        maxTtfbMs: 250,
        maxFcpMs: 1000,
        maxLcpMs: 1800,
        maxCls: 0.05,
        maxLoadMs: 1800,
      },
    },
    description:
      "Measure Core Web Vitals (LCP, CLS, INP, FCP, TTFB, DOMContentLoaded, Load) on the active Playwright page.",
    inputSchema: z.object({
      maxTtfbMs: z.number().positive().optional(),
      maxFcpMs: z.number().positive().optional(),
      maxLcpMs: z.number().positive().optional(),
      maxCls: z.number().min(0).optional(),
      maxInpMs: z.number().positive().optional(),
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
      const metrics = await ctx.ui.page.evaluate(async () => {
        const nav = performance.getEntriesByType("navigation")[0] as
          | PerformanceNavigationTiming
          | undefined;
        const fcp = performance.getEntriesByName("first-contentful-paint")[0];
        let lcpMs = 0;
        let cls = 0;
        let inpMs = 0;

        try {
          const lcpEntries = performance.getEntriesByType("largest-contentful-paint");
          if (lcpEntries.length > 0) {
            lcpMs = Math.round(lcpEntries[lcpEntries.length - 1]!.startTime);
          }
        } catch {
          // unsupported
        }

        try {
          if (typeof PerformanceObserver !== "undefined") {
            const clsObs = new PerformanceObserver((list) => {
              for (const entry of list.getEntries() as Array<
                PerformanceEntry & { value?: number; hadRecentInput?: boolean }
              >) {
                if (!entry.hadRecentInput && typeof entry.value === "number") {
                  cls += entry.value;
                }
              }
            });
            clsObs.observe({ type: "layout-shift", buffered: true });
            clsObs.takeRecords().forEach((e) => {
              const ls = e as PerformanceEntry & { value?: number; hadRecentInput?: boolean };
              if (!ls.hadRecentInput && typeof ls.value === "number") cls += ls.value;
            });
            clsObs.disconnect();

            const inpObs = new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) {
                if (entry.duration > inpMs) inpMs = Math.round(entry.duration);
              }
            });
            inpObs.observe({ type: "event", buffered: true });
            inpObs.takeRecords().forEach((e) => {
              if (e.duration > inpMs) inpMs = Math.round(e.duration);
            });
            inpObs.disconnect();
          }
        } catch {
          // unsupported observer type
        }

        return {
          ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : 0,
          domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : 0,
          loadMs: nav ? Math.round(nav.loadEventEnd) : 0,
          fcpMs: fcp ? Math.round(fcp.startTime) : 0,
          lcpMs,
          cls: Math.round(cls * 1000) / 1000,
          inpMs,
        };
      });

      ctx.setStepReport?.({
        kind: "perf",
        summary: `CWV: LCP=${metrics.lcpMs}ms, CLS=${metrics.cls}, TTFB=${metrics.ttfbMs}ms, FCP=${metrics.fcpMs}ms`,
        metrics,
      });

      const violations: string[] = [];
      if (input.maxTtfbMs !== undefined && metrics.ttfbMs > input.maxTtfbMs) {
        violations.push(`ttfbMs=${metrics.ttfbMs} > maxTtfbMs=${input.maxTtfbMs}`);
      }
      if (input.maxFcpMs !== undefined && metrics.fcpMs > input.maxFcpMs) {
        violations.push(`fcpMs=${metrics.fcpMs} > maxFcpMs=${input.maxFcpMs}`);
      }
      if (input.maxLcpMs !== undefined && metrics.lcpMs > input.maxLcpMs) {
        violations.push(`lcpMs=${metrics.lcpMs} > maxLcpMs=${input.maxLcpMs}`);
      }
      if (input.maxCls !== undefined && metrics.cls > input.maxCls) {
        violations.push(`cls=${metrics.cls} > maxCls=${input.maxCls}`);
      }
      if (input.maxInpMs !== undefined && metrics.inpMs > input.maxInpMs) {
        violations.push(`inpMs=${metrics.inpMs} > maxInpMs=${input.maxInpMs}`);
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
      jsonBody: z.unknown().optional(),
      vus: z.number().int().min(1).default(5),
      durationSec: z.number().int().min(1).default(5),
      stages: z
        .array(z.object({ duration: z.string().min(1), target: z.number().int().min(0) }))
        .optional(),
      maxP95Ms: z.number().positive().optional(),
      maxP99Ms: z.number().positive().optional(),
      maxAvgMs: z.number().positive().optional(),
      minRps: z.number().positive().optional(),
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
      for (const st of input.stages ?? []) {
        if (st.target > maxVus) {
          throw new Error(
            `perf.k6Load safety cap: stage target (${st.target}) exceeds configured maxVus (${maxVus}).`,
          );
        }
      }
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const serializedBody =
        input.body ?? (input.jsonBody !== undefined ? JSON.stringify(input.jsonBody) : undefined);
      const headers =
        input.jsonBody !== undefined
          ? { "content-type": "application/json", ...(input.headers ?? {}) }
          : input.headers;
      const summary = await runK6({
        url: targetUrl,
        method: input.method,
        headers,
        body: serializedBody,
        vus: input.vus,
        durationSec: input.durationSec,
        stages: input.stages,
      });

      ctx.setStepReport?.({
        kind: "perf",
        summary: `k6 ${input.method} ${input.path}: p95=${summary.p95Ms}ms, err=${(summary.errorRate * 100).toFixed(2)}%`,
        metrics: {
          vus: summary.vus,
          durationSec: summary.durationSec,
          requests: summary.requests,
          p95Ms: summary.p95Ms,
          ...(summary.p99Ms !== undefined ? { p99Ms: summary.p99Ms } : {}),
          avgMs: summary.avgMs,
          ...(summary.rps !== undefined ? { rps: summary.rps } : {}),
          errorRate: summary.errorRate,
        },
      });

      const violations: string[] = [];
      if (input.maxP95Ms !== undefined && summary.p95Ms > input.maxP95Ms) {
        violations.push(`p95Ms=${summary.p95Ms} > maxP95Ms=${input.maxP95Ms}`);
      }
      if (
        input.maxP99Ms !== undefined &&
        summary.p99Ms !== undefined &&
        summary.p99Ms > input.maxP99Ms
      ) {
        violations.push(`p99Ms=${summary.p99Ms} > maxP99Ms=${input.maxP99Ms}`);
      }
      if (input.maxAvgMs !== undefined && summary.avgMs > input.maxAvgMs) {
        violations.push(`avgMs=${summary.avgMs} > maxAvgMs=${input.maxAvgMs}`);
      }
      if (input.minRps !== undefined && summary.rps !== undefined && summary.rps < input.minRps) {
        violations.push(`rps=${summary.rps} < minRps=${input.minRps}`);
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
      formFactor: z.enum(["mobile", "desktop"]).optional().default("desktop"),
      minPerformanceScore: z.number().min(0).max(100).default(70),
      minAccessibilityScore: z.number().min(0).max(100).optional(),
      minSeoScore: z.number().min(0).max(100).optional(),
      maxLcpMs: z.number().positive().optional(),
      maxCls: z.number().min(0).optional(),
      maxTbtMs: z.number().positive().optional(),
    }),
    async run(ctx, input) {
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const summary = await runLighthouse({ url: targetUrl, formFactor: input.formFactor });
      ctx.setStepReport?.({
        kind: "perf",
        summary: `Lighthouse (${input.formFactor}): score=${summary.performanceScore}`,
        metrics: {
          performanceScore: summary.performanceScore,
          ...(summary.accessibilityScore !== undefined
            ? { accessibilityScore: summary.accessibilityScore }
            : {}),
          ...(summary.seoScore !== undefined ? { seoScore: summary.seoScore } : {}),
          ...(summary.lcpMs !== undefined ? { lcpMs: summary.lcpMs } : {}),
          ...(summary.cls !== undefined ? { cls: summary.cls } : {}),
          ...(summary.tbtMs !== undefined ? { tbtMs: summary.tbtMs } : {}),
        },
      });
      const violations: string[] = [];
      if (summary.performanceScore < input.minPerformanceScore) {
        violations.push(
          `performanceScore=${summary.performanceScore} < minPerformanceScore=${input.minPerformanceScore}`,
        );
      }
      if (
        input.minAccessibilityScore !== undefined &&
        summary.accessibilityScore !== undefined &&
        summary.accessibilityScore < input.minAccessibilityScore
      ) {
        violations.push(
          `accessibilityScore=${summary.accessibilityScore} < minAccessibilityScore=${input.minAccessibilityScore}`,
        );
      }
      if (
        input.minSeoScore !== undefined &&
        summary.seoScore !== undefined &&
        summary.seoScore < input.minSeoScore
      ) {
        violations.push(`seoScore=${summary.seoScore} < minSeoScore=${input.minSeoScore}`);
      }
      if (
        input.maxLcpMs !== undefined &&
        summary.lcpMs !== undefined &&
        summary.lcpMs > input.maxLcpMs
      ) {
        violations.push(`lcpMs=${summary.lcpMs} > maxLcpMs=${input.maxLcpMs}`);
      }
      if (input.maxCls !== undefined && summary.cls !== undefined && summary.cls > input.maxCls) {
        violations.push(`cls=${summary.cls} > maxCls=${input.maxCls}`);
      }
      if (
        input.maxTbtMs !== undefined &&
        summary.tbtMs !== undefined &&
        summary.tbtMs > input.maxTbtMs
      ) {
        violations.push(`tbtMs=${summary.tbtMs} > maxTbtMs=${input.maxTbtMs}`);
      }
      if (violations.length > 0) {
        throw new Error(`perf.lighthouse threshold breached: ${violations.join("; ")}`);
      }
      return summary;
    },
  });

  return [webVitals, k6Load, lighthouse];
}

export const perfActions: ActionDefinition[] = createPerfActions();

export function perfPlugin(options: PerfPluginOptions = {}): QakitPlugin {
  return {
    id: "@qakit-pw/perf",
    capability: "perf",
    version: "0.2.0",
    actions: createPerfActions(options),
  };
}
