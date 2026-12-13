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
  rawSummaryJson?: string;
}

export interface LighthouseSummary {
  url: string;
  performanceScore: number;
  accessibilityScore?: number;
  seoScore?: number;
  bestPracticesScore?: number;
  lcpMs?: number;
  cls?: number;
  tbtMs?: number;
  rawJson?: string;
  rawHtml?: string;
}

export interface PerfPluginOptions {
  /** Maximum virtual users permitted per k6 run (default: 50, or limits.perf.k6.maxVus). */
  readonly maxVus?: number;
  /** Maximum load duration in seconds permitted per k6 run (default: 120, or limits.perf.k6.maxDurationSec). */
  readonly maxDurationSec?: number;
  /** Maximum RPS for arrival-rate scenarios (default: 200, or limits.perf.k6.maxRps). */
  readonly maxRps?: number;
  /** Injectable k6 runner for deterministic testing without requiring k6 binary. */
  readonly runK6?: (args: {
    url: string;
    method: string;
    headers?: Record<string, string>;
    body?: string;
    vus: number;
    durationSec: number;
    stages?: ReadonlyArray<{ duration: string; target: number }>;
    scenarios?: Record<string, unknown>;
    requests?: ReadonlyArray<{
      method: string;
      url: string;
      headers?: Record<string, string>;
      body?: string;
    }>;
    checks?: ReadonlyArray<{ name: string; status?: number; bodyIncludes?: string }>;
    thresholds?: Record<string, string[]>;
  }) => Promise<K6LoadSummary>;
  /** Injectable Lighthouse runner for deterministic testing. */
  readonly runLighthouse?: (args: {
    url: string;
    formFactor?: "mobile" | "desktop";
    categories?: string[];
    onlyAudits?: string[];
    extraHeaders?: Record<string, string>;
    throttlingMethod?: "devtools" | "simulate" | "provided";
    outputFormats?: Array<"json" | "html">;
  }) => Promise<LighthouseSummary>;
}

async function defaultRunK6(args: {
  url: string;
  method: string;
  headers?: Record<string, string>;
  body?: string;
  vus: number;
  durationSec: number;
  stages?: ReadonlyArray<{ duration: string; target: number }>;
  scenarios?: Record<string, unknown>;
  requests?: ReadonlyArray<{
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: string;
  }>;
  checks?: ReadonlyArray<{ name: string; status?: number; bodyIncludes?: string }>;
  thresholds?: Record<string, string[]>;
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
    scenarios: args.scenarios ?? null,
    requests: args.requests ?? null,
    checks: args.checks ?? null,
    thresholds: args.thresholds ?? null,
  });

  const script = `import http from "k6/http";
import { check } from "k6";
const CFG = ${cfg};
export const options = {
  ...(CFG.scenarios ? { scenarios: CFG.scenarios } : (CFG.stages && CFG.stages.length > 0 ? { stages: CFG.stages } : { vus: CFG.vus, duration: CFG.duration })),
  ...(CFG.thresholds ? { thresholds: CFG.thresholds } : {}),
};
export default function () {
  const targets = CFG.requests && CFG.requests.length > 0
    ? CFG.requests
    : [{ method: CFG.method, url: CFG.url, headers: CFG.headers, body: CFG.body }];
  for (const t of targets) {
    const res = http.request(t.method, t.url, t.body ?? null, { headers: t.headers ?? CFG.headers, redirects: 0 });
    const rules = { "status < 400": (r) => r.status >= 200 && r.status < 400 };
    if (CFG.checks) {
      for (const c of CFG.checks) {
        rules[c.name] = (r) => {
          if (c.status !== undefined && r.status !== c.status) return false;
          if (c.bodyIncludes && !(r.body || "").includes(c.bodyIncludes)) return false;
          return true;
        };
      }
    }
    check(res, rules);
  }
}
`;

  try {
    await fs.writeFile(scriptFile, script, "utf8");
    await execFileAsync("k6", ["run", "--quiet", "--summary-export", summaryFile, scriptFile], {
      shell: false,
      timeout: (args.durationSec + 30) * 1000,
      windowsHide: true,
    });
    const rawText = await fs.readFile(summaryFile, "utf8");
    const raw = JSON.parse(rawText) as {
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
      rawSummaryJson: rawText,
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
  categories?: string[];
  onlyAudits?: string[];
  extraHeaders?: Record<string, string>;
  throttlingMethod?: "devtools" | "simulate" | "provided";
  outputFormats?: Array<"json" | "html">;
}): Promise<LighthouseSummary> {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-lh-"));
  const baseOut = path.join(tmpDir, "report");
  const formats = args.outputFormats?.length ? args.outputFormats : ["json"];
  const formFactor = args.formFactor ?? "desktop";
  const cats = args.categories?.length ? args.categories : ["performance", "accessibility", "seo"];
  try {
    const cliArgs = [
      args.url,
      ...formats.map((f) => `--output=${f}`),
      `--output-path=${baseOut}`,
      "--quiet",
      `--only-categories=${cats.join(",")}`,
      `--form-factor=${formFactor}`,
      ...(formFactor === "desktop" ? ["--screenEmulation.disabled"] : []),
      ...(args.onlyAudits?.length ? [`--only-audits=${args.onlyAudits.join(",")}`] : []),
      ...(args.throttlingMethod ? [`--throttling-method=${args.throttlingMethod}`] : []),
      ...(args.extraHeaders && Object.keys(args.extraHeaders).length > 0
        ? [`--extra-headers=${JSON.stringify(args.extraHeaders)}`]
        : []),
      "--chrome-flags=--headless --no-sandbox",
    ];
    await execFileAsync("lighthouse", cliArgs, {
      shell: false,
      timeout: 90_000,
      windowsHide: true,
    });
    const jsonFile =
      formats.length === 1 && formats[0] === "json" ? `${baseOut}` : `${baseOut}.report.json`;
    const htmlFile = `${baseOut}.report.html`;
    const rawJson = await fs
      .readFile(jsonFile, "utf8")
      .catch(async () => fs.readFile(`${baseOut}.json`, "utf8"));
    const rawHtml = formats.includes("html")
      ? await fs.readFile(htmlFile, "utf8").catch(() => undefined)
      : undefined;
    const parsed = JSON.parse(rawJson) as {
      categories?: {
        performance?: { score?: number };
        accessibility?: { score?: number };
        seo?: { score?: number };
        "best-practices"?: { score?: number };
      };
      audits?: {
        "largest-contentful-paint"?: { numericValue?: number };
        "cumulative-layout-shift"?: { numericValue?: number };
        "total-blocking-time"?: { numericValue?: number };
      };
    };
    const accScore = parsed.categories?.accessibility?.score;
    const seoScore = parsed.categories?.seo?.score;
    const bpScore = parsed.categories?.["best-practices"]?.score;
    return {
      url: args.url,
      performanceScore: Math.round((parsed.categories?.performance?.score ?? 0) * 100),
      ...(accScore !== undefined ? { accessibilityScore: Math.round(accScore * 100) } : {}),
      ...(seoScore !== undefined ? { seoScore: Math.round(seoScore * 100) } : {}),
      ...(bpScore !== undefined ? { bestPracticesScore: Math.round(bpScore * 100) } : {}),
      lcpMs: parsed.audits?.["largest-contentful-paint"]?.numericValue,
      cls: parsed.audits?.["cumulative-layout-shift"]?.numericValue,
      tbtMs: parsed.audits?.["total-blocking-time"]?.numericValue,
      rawJson,
      ...(rawHtml ? { rawHtml } : {}),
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
      maxTbtMs: z.number().positive().optional(),
      maxLoadMs: z.number().positive().optional(),
      networkProfile: z.enum(["none", "slow3g", "4g"]).optional(),
      cpuSlowdown: z.number().int().min(1).max(8).optional(),
      resourceBudgets: z
        .object({
          maxRequests: z.number().int().positive().optional(),
          maxBytes: z.number().int().positive().optional(),
        })
        .optional(),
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
      if ((input.networkProfile && input.networkProfile !== "none") || input.cpuSlowdown) {
        try {
          const cdp = await ctx.ui.context.newCDPSession(ctx.ui.page);
          if (input.networkProfile === "slow3g") {
            await cdp.send("Network.emulateNetworkConditions", {
              offline: false,
              latency: 400,
              downloadThroughput: (400 * 1024) / 8,
              uploadThroughput: (400 * 1024) / 8,
            });
          } else if (input.networkProfile === "4g") {
            await cdp.send("Network.emulateNetworkConditions", {
              offline: false,
              latency: 40,
              downloadThroughput: (4 * 1024 * 1024) / 8,
              uploadThroughput: (1.5 * 1024 * 1024) / 8,
            });
          }
          if (input.cpuSlowdown && input.cpuSlowdown > 1) {
            await cdp.send("Emulation.setCPUThrottlingRate", { rate: input.cpuSlowdown });
          }
          await cdp.detach().catch(() => {});
        } catch {
          // Non-Chromium engines do not expose CDP; ignore gracefully
        }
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

        let tbtMs = 0;
        try {
          for (const lt of performance.getEntriesByType("longtask")) {
            if (lt.duration > 50) tbtMs += Math.round(lt.duration - 50);
          }
        } catch {
          // unsupported
        }
        const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
        const resourceRequests = resources.length;
        const resourceBytes = resources.reduce(
          (acc, r) => acc + (r.transferSize || r.encodedBodySize || 0),
          0,
        );

        return {
          ttfbMs: nav ? Math.round(nav.responseStart - nav.requestStart) : 0,
          domContentLoadedMs: nav ? Math.round(nav.domContentLoadedEventEnd) : 0,
          loadMs: nav ? Math.round(nav.loadEventEnd) : 0,
          fcpMs: fcp ? Math.round(fcp.startTime) : 0,
          lcpMs,
          cls: Math.round(cls * 1000) / 1000,
          inpMs,
          tbtMs,
          resourceRequests,
          resourceBytes,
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
      if (input.maxTbtMs !== undefined && metrics.tbtMs > input.maxTbtMs) {
        violations.push(`tbtMs=${metrics.tbtMs} > maxTbtMs=${input.maxTbtMs}`);
      }
      if (
        input.resourceBudgets?.maxRequests !== undefined &&
        metrics.resourceRequests > input.resourceBudgets.maxRequests
      ) {
        violations.push(
          `resourceRequests=${metrics.resourceRequests} > maxRequests=${input.resourceBudgets.maxRequests}`,
        );
      }
      if (
        input.resourceBudgets?.maxBytes !== undefined &&
        metrics.resourceBytes > input.resourceBudgets.maxBytes
      ) {
        violations.push(
          `resourceBytes=${metrics.resourceBytes} > maxBytes=${input.resourceBudgets.maxBytes}`,
        );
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
      scenarios: z.record(z.string(), z.unknown()).optional(),
      requests: z
        .array(
          z.object({
            path: z.string().min(1),
            method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"]).default("GET"),
            headers: z.record(z.string(), z.string()).optional(),
            body: z.string().optional(),
          }),
        )
        .optional(),
      checks: z
        .array(
          z.object({
            name: z.string().min(1),
            status: z.number().int().optional(),
            bodyIncludes: z.string().optional(),
          }),
        )
        .optional(),
      thresholds: z.record(z.string(), z.array(z.string())).optional(),
      attachSummary: z.boolean().default(true),
      maxP95Ms: z.number().positive().optional(),
      maxP99Ms: z.number().positive().optional(),
      maxAvgMs: z.number().positive().optional(),
      minRps: z.number().positive().optional(),
      maxErrorRate: z.number().min(0).max(1).optional(),
    }),
    async run(ctx, input) {
      const parseDurationSec = (d: unknown): number => {
        if (typeof d !== "string") return 0;
        const m = /^(\d+(?:\.\d+)?)(ms|s|m|h)$/i.exec(d.trim());
        if (!m) return Number.POSITIVE_INFINITY;
        const n = Number(m[1]);
        const u = m[2]!.toLowerCase();
        return u === "ms" ? n / 1000 : u === "s" ? n : u === "m" ? n * 60 : n * 3600;
      };
      const effectiveMaxVus = Math.min(maxVus, ctx.limits?.perf.k6.maxVus ?? maxVus);
      const effectiveMaxDur = Math.min(
        maxDurationSec,
        ctx.limits?.perf.k6.maxDurationSec ?? maxDurationSec,
      );
      const effectiveMaxRps = Math.min(
        options.maxRps ?? Number.POSITIVE_INFINITY,
        ctx.limits?.perf.k6.maxRps ?? 200,
      );
      if (input.vus > effectiveMaxVus) {
        throw new Error(
          `perf.k6Load safety cap: vus (${input.vus}) exceeds configured maxVus (${effectiveMaxVus}).`,
        );
      }
      if (input.durationSec > effectiveMaxDur) {
        throw new Error(
          `perf.k6Load safety cap: durationSec (${input.durationSec}) exceeds configured maxDurationSec (${effectiveMaxDur}).`,
        );
      }
      let stagesDur = 0;
      for (const st of input.stages ?? []) {
        if (st.target > effectiveMaxVus) {
          throw new Error(
            `perf.k6Load safety cap: stage target (${st.target}) exceeds configured maxVus (${effectiveMaxVus}).`,
          );
        }
        stagesDur += parseDurationSec(st.duration);
      }
      if (stagesDur > effectiveMaxDur) {
        throw new Error(
          `perf.k6Load safety cap: total stages duration (${stagesDur}s) exceeds ${effectiveMaxDur}s.`,
        );
      }
      if (input.scenarios) {
        for (const sc of Object.values(input.scenarios)) {
          if (sc && typeof sc === "object") {
            const r = sc as Record<string, unknown>;
            for (const vuKey of ["vus", "maxVUs", "preAllocatedVUs"] as const) {
              if (typeof r[vuKey] === "number" && (r[vuKey] as number) > effectiveMaxVus) {
                throw new Error(
                  `perf.k6Load safety cap: scenario ${vuKey} (${r[vuKey]}) exceeds ${effectiveMaxVus}.`,
                );
              }
            }
            for (const rpsKey of ["rate", "startRate"] as const) {
              if (typeof r[rpsKey] === "number" && (r[rpsKey] as number) > effectiveMaxRps) {
                throw new Error(
                  `perf.k6Load safety cap: scenario ${rpsKey} (${r[rpsKey]}) exceeds ${effectiveMaxRps}.`,
                );
              }
            }
            if (r.duration && parseDurationSec(r.duration) > effectiveMaxDur) {
              throw new Error(
                `perf.k6Load safety cap: scenario duration exceeds ${effectiveMaxDur}s.`,
              );
            }
            if (Array.isArray(r.stages)) {
              let scDur = 0;
              const isArrival = String(r.executor ?? "").includes("arrival-rate");
              for (const st of r.stages as Array<{ target?: number; duration?: string }>) {
                if (typeof st.target === "number") {
                  const limit = isArrival ? effectiveMaxRps : effectiveMaxVus;
                  if (st.target > limit) {
                    throw new Error(
                      `perf.k6Load safety cap: scenario stage target (${st.target}) exceeds ${limit}.`,
                    );
                  }
                }
                scDur += parseDurationSec(st.duration);
              }
              if (scDur > effectiveMaxDur) {
                throw new Error(
                  `perf.k6Load safety cap: scenario stages duration (${scDur}s) exceeds ${effectiveMaxDur}s.`,
                );
              }
            }
          }
        }
      }
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const resolvedRequests = input.requests?.map((r) => ({
        method: r.method,
        url: assertAllowedTargetUrl(r.path, ctx.baseUrl),
        headers: r.headers,
        body: r.body,
      }));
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
        scenarios: input.scenarios,
        requests: resolvedRequests,
        checks: input.checks,
        thresholds: input.thresholds,
      });
      if (input.attachSummary && summary.rawSummaryJson) {
        await ctx.attachArtifact?.("k6-summary.json", summary.rawSummaryJson, "application/json");
      }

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
      categories: z
        .array(z.enum(["performance", "accessibility", "seo", "best-practices", "pwa"]))
        .optional(),
      onlyAudits: z.array(z.string().min(1)).optional(),
      extraHeaders: z.record(z.string(), z.string()).optional(),
      throttlingMethod: z.enum(["devtools", "simulate", "provided"]).optional(),
      outputFormats: z.array(z.enum(["json", "html"])).default(["json"]),
      minPerformanceScore: z.number().min(0).max(100).default(70),
      minAccessibilityScore: z.number().min(0).max(100).optional(),
      minSeoScore: z.number().min(0).max(100).optional(),
      minBestPracticesScore: z.number().min(0).max(100).optional(),
      maxLcpMs: z.number().positive().optional(),
      maxCls: z.number().min(0).optional(),
      maxTbtMs: z.number().positive().optional(),
    }),
    async run(ctx, input) {
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const summary = await runLighthouse({
        url: targetUrl,
        formFactor: input.formFactor,
        categories: input.categories,
        onlyAudits: input.onlyAudits,
        extraHeaders: input.extraHeaders,
        throttlingMethod: input.throttlingMethod,
        outputFormats: input.outputFormats,
      });
      if (summary.rawJson) {
        await ctx.attachArtifact?.("lighthouse-report.json", summary.rawJson, "application/json");
      }
      if (summary.rawHtml) {
        await ctx.attachArtifact?.("lighthouse-report.html", summary.rawHtml, "text/html");
      }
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
