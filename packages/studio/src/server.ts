import { execFile, spawn } from "node:child_process";
import fs from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { promisify } from "node:util";
import {
  addTestsToSuiteFile,
  assertReadOnlySql,
  checkCommandAvailable,
  createWorkspaceFolder,
  deleteWorkspaceAsset,
  formatHtmlReport,
  formatJsonReport,
  formatJunitXmlReport,
  formatSarifReport,
  getPlaywrightExecutablePath,
  inferActionCapability,
  type LoadedQakitRuntime,
  listWorkspaceAssets,
  loadDataModule,
  loadJsonTestSuite,
  loadQakitConfig,
  loadWorkspaceDotEnv,
  loadYamlTestAsset,
  moveOrRenameWorkspaceAsset,
  parseDotEnv,
  parseJsonTestSuite,
  parseShardSpec,
  parseYamlTestAsset,
  type RunEvent,
  redactSecrets,
  resolveLimits,
  resolveSafePath,
  resolveTemplateValue,
  runTestAssetFile,
  runTestFolder,
  runTestSuiteFile,
  writeAllureResults,
} from "@qakit-pw/core";
import { request as playwrightRequest } from "playwright";
import { stringify as stringifyYaml } from "yaml";
import { StudioHistoryStore } from "./history.js";
import { StudioRecorderController } from "./recorder.js";
import { renderStudioHtml } from "./ui.js";

export interface StudioServerHandle {
  readonly url: string;
  readonly port: number;
  close(): Promise<void>;
}

const STATIC_MIME: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".ttf": "font/ttf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

const execFileAsync = promisify(execFile);

let cachedTraceViewerDir: string | undefined;
function resolveTraceViewerDir(): string {
  if (cachedTraceViewerDir) return cachedTraceViewerDir;
  const req = createRequire(import.meta.url);
  const pwPkg = req.resolve("playwright/package.json");
  const pwReq = createRequire(pwPkg);
  const corePkg = pwReq.resolve("playwright-core/package.json");
  cachedTraceViewerDir = path.join(path.dirname(corePkg), "lib", "vite", "traceViewer");
  return cachedTraceViewerDir;
}

let cachedAllureCliPath: string | undefined;
function resolveAllureCliScript(workspaceRoot?: string): string | undefined {
  if (cachedAllureCliPath) return cachedAllureCliPath;
  const roots = [import.meta.url];
  if (workspaceRoot) {
    roots.push(path.join(workspaceRoot, "package.json"));
  }
  for (const root of roots) {
    try {
      const req = createRequire(root);
      const allureMain = req.resolve("allure");
      // allure main is `<pkg>/dist/index.js`, CLI is `<pkg>/cli.js`
      cachedAllureCliPath = path.resolve(path.dirname(allureMain), "..", "cli.js");
      return cachedAllureCliPath;
    } catch {
      // Try next resolution root
    }
  }
  return undefined;
}

function flattenKeys(obj: unknown, prefix = "", depth = 0): string[] {
  if (!obj || typeof obj !== "object" || depth > 5) return [];
  const keys: string[] = [];
  if (Array.isArray(obj)) {
    const first = obj[0];
    if (first && typeof first === "object" && !Array.isArray(first)) {
      for (const [k, v] of Object.entries(first as Record<string, unknown>)) {
        keys.push(`$row.${k}`);
        if (prefix) keys.push(`$data.${prefix}.0.${k}`);
        if (v && typeof v === "object") {
          keys.push(...flattenKeys(v, prefix ? `${prefix}.0.${k}` : `0.${k}`, depth + 1));
        }
      }
    }
    return [...new Set(keys)];
  }
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const next = prefix ? `${prefix}.${k}` : k;
    keys.push(`$data.${next}`);
    if (v && typeof v === "object") {
      keys.push(...flattenKeys(v, next, depth + 1));
    }
  }
  return [...new Set(keys)];
}

async function readJsonBody<T>(req: http.IncomingMessage): Promise<T> {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 2 * 1024 * 1024) {
      throw new Error("Request body exceeds 2MB limit.");
    }
  }
  return (body.trim() ? JSON.parse(body) : {}) as T;
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(JSON.stringify(redactSecrets(payload)));
}

function sendRawJson(res: http.ServerResponse, status: number, payload: unknown): void {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(JSON.stringify(payload));
}

function isAllowedLocalRequest(req: http.IncomingMessage, actualPort: number): boolean {
  const allowedHosts = new Set([`127.0.0.1:${actualPort}`, `localhost:${actualPort}`]);
  const host = (req.headers.host ?? "").toLowerCase();
  if (!allowedHosts.has(host)) return false;

  const allowedOrigins = new Set([
    `http://127.0.0.1:${actualPort}`,
    `http://localhost:${actualPort}`,
  ]);
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin.toLowerCase())) return false;

  if (req.headers["sec-fetch-site"] === "cross-site") return false;

  const isMutating = req.method === "POST" || req.method === "PUT" || req.method === "DELETE";
  if (isMutating && !origin && req.method !== "DELETE") {
    const ct = (req.headers["content-type"] ?? "").toLowerCase();
    if (ct && !ct.includes("application/json")) return false;
  }

  return true;
}

const OPTIONAL_PLUGIN_SPECS = [
  {
    package: "@qakit-pw/mobile",
    id: "mobile",
    label: "Mobile Automation (Appium 2 Android / iOS)",
    importName: "mobilePlugin",
    defaultInit: 'mobilePlugin({ serverUrl: "http://127.0.0.1:4723" })',
  },
  {
    package: "@qakit-pw/perf",
    id: "perf",
    label: "Performance Testing (Web Vitals, k6, Lighthouse)",
    importName: "perfPlugin",
    defaultInit: "perfPlugin()",
  },
  {
    package: "@qakit-pw/security",
    id: "security",
    label: "Security Audit (Headers, Cookies, CORS, Auth, Nuclei)",
    importName: "securityPlugin",
    defaultInit: "securityPlugin()",
  },
] as const;

function isPackageResolvable(workspaceRoot: string, pkgName: string): boolean {
  try {
    const req = createRequire(path.join(workspaceRoot, "package.json"));
    req.resolve(pkgName);
    return true;
  } catch {
    return false;
  }
}

interface OptionalCatalogItem {
  id: string;
  scope: "global";
  description: string;
  capability: string;
  label: string;
  riskLevel: string;
  enabled: false;
  installed: boolean;
  pluginPackage: string;
  jsonSchema: Record<string, unknown>;
}

function getOptionalPluginCatalog(
  registeredIds: ReadonlySet<string>,
  workspaceRoot: string,
): OptionalCatalogItem[] {
  const installedByPkg = new Map<string, boolean>(
    OPTIONAL_PLUGIN_SPECS.map((s) => [s.package, isPackageResolvable(workspaceRoot, s.package)]),
  );
  const defs: Array<Omit<OptionalCatalogItem, "enabled" | "installed" | "jsonSchema">> = [
    {
      id: "perf.webVitals",
      scope: "global",
      description: "Measure Core Web Vitals (LCP, FCP, TTFB, CLS) on active Playwright page",
      capability: "perf",
      label: "Web Vitals",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/perf",
    },
    {
      id: "perf.k6Load",
      scope: "global",
      description: "Run Grafana k6 HTTP load test with VU/stages and p95/p99/RPS SLA assertions",
      capability: "perf",
      label: "k6 Load Test",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/perf",
    },
    {
      id: "perf.lighthouse",
      scope: "global",
      description: "Run Lighthouse audit (performance, accessibility, SEO, LCP, CLS, TBT)",
      capability: "perf",
      label: "Lighthouse Audit",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/perf",
    },
    {
      id: "security.auditHeaders",
      scope: "global",
      description:
        "Audit HTTP security response headers (CSP, nosniff, X-Frame-Options, Referrer-Policy, HSTS)",
      capability: "security",
      label: "Audit Security Headers",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/security",
    },
    {
      id: "security.auditCookies",
      scope: "global",
      description: "Audit Set-Cookie flags (HttpOnly, Secure, SameSite)",
      capability: "security",
      label: "Audit Cookies",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/security",
    },
    {
      id: "security.auditCors",
      scope: "global",
      description: "Check CORS headers for wildcard/reflected origin with credentials",
      capability: "security",
      label: "Audit CORS",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/security",
    },
    {
      id: "security.auditAuth",
      scope: "global",
      description: "Verify unauthenticated requests are rejected with 401/403",
      capability: "security",
      label: "Audit Auth Guard",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/security",
    },
    {
      id: "security.scanExposure",
      scope: "global",
      description: "Probe sensitive files/endpoints (.env, .git/config, actuator, swagger)",
      capability: "security",
      label: "Scan Exposure",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/security",
    },
    {
      id: "security.nucleiScan",
      scope: "global",
      description: "Run Nuclei vulnerability scanner with safe-tag allowlist",
      capability: "security",
      label: "Nuclei Scan",
      riskLevel: "moderate",
      pluginPackage: "@qakit-pw/security",
    },
    {
      id: "mobile.startSession",
      scope: "global",
      description: "Start an Appium 2 W3C WebDriver mobile session (Android / iOS)",
      capability: "mobile",
      label: "Start Mobile Session",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/mobile",
    },
    {
      id: "mobile.tap",
      scope: "global",
      description: "Tap a mobile element",
      capability: "mobile",
      label: "Mobile Tap",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/mobile",
    },
    {
      id: "mobile.tapAt",
      scope: "global",
      description: "Tap exact screen coordinates (x, y)",
      capability: "mobile",
      label: "Mobile Tap Coordinates",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/mobile",
    },
    {
      id: "mobile.fill",
      scope: "global",
      description: "Fill text into a mobile input",
      capability: "mobile",
      label: "Mobile Fill",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/mobile",
    },
    {
      id: "mobile.getPageSource",
      scope: "global",
      description: "Retrieve mobile UI hierarchy XML source",
      capability: "mobile",
      label: "Mobile XML Source",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/mobile",
    },
    {
      id: "mobile.screenshot",
      scope: "global",
      description: "Capture mobile device screenshot",
      capability: "mobile",
      label: "Mobile Screenshot",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/mobile",
    },
    {
      id: "mobile.closeSession",
      scope: "global",
      description: "Close active Appium 2 mobile session",
      capability: "mobile",
      label: "Close Mobile Session",
      riskLevel: "safe",
      pluginPackage: "@qakit-pw/mobile",
    },
  ];
  const optionalSchemas: Record<string, Record<string, unknown>> = {
    "perf.webVitals": {
      type: "object",
      properties: {
        maxLcpMs: { type: "number", description: "Max Largest Contentful Paint (ms)" },
        maxCls: { type: "number", description: "Max Cumulative Layout Shift" },
        maxTtfbMs: { type: "number", description: "Max Time To First Byte (ms)" },
        maxFcpMs: { type: "number", description: "Max First Contentful Paint (ms)" },
        maxTbtMs: { type: "number", description: "Max Total Blocking Time (ms)" },
        networkProfile: { type: "string", enum: ["none", "slow3g", "4g"] },
        cpuSlowdown: { type: "number" },
      },
    },
    "perf.k6Load": {
      type: "object",
      properties: {
        path: { type: "string", default: "/" },
        method: {
          type: "string",
          enum: ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"],
          default: "GET",
        },
        vus: { type: "number", default: 5 },
        durationSec: { type: "number", default: 5 },
        maxP95Ms: { type: "number" },
        maxErrorRate: { type: "number" },
      },
    },
    "perf.lighthouse": {
      type: "object",
      properties: {
        path: { type: "string", default: "/" },
        formFactor: { type: "string", enum: ["desktop", "mobile"], default: "desktop" },
        minPerformanceScore: { type: "number", default: 70 },
        minAccessibilityScore: { type: "number" },
        minSeoScore: { type: "number" },
        maxLcpMs: { type: "number" },
        maxCls: { type: "number" },
      },
    },
    "security.auditHeaders": {
      type: "object",
      properties: {
        path: { type: "string", default: "/" },
        requireHsts: { type: "boolean", default: false },
        forbidPoweredBy: { type: "boolean", default: true },
        failOnSeverity: { type: "string", enum: ["info", "low", "medium", "high", "critical"] },
      },
    },
    "security.auditCookies": {
      type: "object",
      properties: {
        path: { type: "string", default: "/" },
        method: { type: "string", enum: ["GET", "POST"], default: "GET" },
        requireSecure: { type: "boolean", default: false },
      },
    },
    "security.auditCors": {
      type: "object",
      properties: {
        path: { type: "string", default: "/" },
        probeOrigin: { type: "string", default: "https://evil.example" },
      },
    },
    "security.auditAuth": {
      type: "object",
      required: ["path"],
      properties: {
        path: { type: "string", default: "/api/orders" },
        method: { type: "string", enum: ["GET", "POST", "PUT", "PATCH", "DELETE"], default: "GET" },
      },
    },
    "security.scanExposure": {
      type: "object",
      properties: {
        path: { type: "string", default: "/" },
      },
    },
    "security.nucleiScan": {
      type: "object",
      properties: {
        path: { type: "string", default: "/" },
        severities: { type: "array", items: { type: "string" } },
        tags: { type: "array", items: { type: "string" } },
        failOnSeverity: {
          type: "string",
          enum: ["info", "low", "medium", "high", "critical"],
          default: "high",
        },
      },
    },
    "mobile.startSession": {
      type: "object",
      required: ["platformName", "deviceName"],
      properties: {
        platformName: { type: "string", enum: ["Android", "iOS"], default: "Android" },
        deviceName: { type: "string", default: "emulator-5554" },
        app: { type: "string" },
        appPackage: { type: "string" },
        appActivity: { type: "string" },
        bundleId: { type: "string" },
      },
    },
    "mobile.tap": {
      type: "object",
      properties: {
        selector: { type: "string" },
        timeoutMs: { type: "number", default: 5000 },
      },
    },
    "mobile.tapAt": {
      type: "object",
      required: ["x", "y"],
      properties: { x: { type: "number" }, y: { type: "number" } },
    },
    "mobile.fill": {
      type: "object",
      required: ["text"],
      properties: { selector: { type: "string" }, text: { type: "string" } },
    },
    "mobile.getPageSource": { type: "object", properties: {} },
    "mobile.screenshot": { type: "object", properties: { name: { type: "string" } } },
    "mobile.closeSession": { type: "object", properties: {} },
  };
  return defs
    .filter((item) => !registeredIds.has(item.id))
    .map((item) => ({
      ...item,
      enabled: false as const,
      installed: installedByPkg.get(item.pluginPackage) ?? false,
      jsonSchema: optionalSchemas[item.id] ?? { type: "object", properties: {} },
    }));
}

export async function startStudioServer(
  runtime: LoadedQakitRuntime,
  options: { port?: number } = {},
): Promise<StudioServerHandle> {
  const recorder = new StudioRecorderController(runtime);
  const history = new StudioHistoryStore(runtime.workspaceRoot);
  const activeRuns = new Map<string, AbortController>();
  let actualPort = options.port ?? 4320;

  const server = http.createServer(async (req, res) => {
    if (!isAllowedLocalRequest(req, actualPort)) {
      sendJson(res, 403, { error: "Forbidden: invalid Host or cross-origin request." });
      return;
    }

    const urlObj = new URL(req.url ?? "/", `http://127.0.0.1:${actualPort}`);
    const pathname = urlObj.pathname;

    try {
      // --- Studio HTML ---
      if (req.method === "GET" && pathname === "/") {
        res.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "x-content-type-options": "nosniff",
          "referrer-policy": "no-referrer",
          "content-security-policy":
            "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
        });
        res.end(renderStudioHtml());
        return;
      }

      // Embedded Playwright Trace Viewer static assets (served directly inside Studio)
      if (req.method === "GET" && pathname === "/trace-viewer") {
        res.writeHead(302, { location: `/trace-viewer/${urlObj.search}` });
        res.end();
        return;
      }

      if (req.method === "GET" && pathname.startsWith("/trace-viewer/")) {
        const tvDir = resolveTraceViewerDir();
        const rawRel = pathname.slice("/trace-viewer/".length) || "index.html";
        let safeAsset: string;
        try {
          const decodedRel = decodeURIComponent(rawRel);
          safeAsset = resolveSafePath(tvDir, decodedRel);
        } catch {
          sendJson(res, 400, { error: "Invalid trace-viewer asset path." });
          return;
        }
        try {
          const buf = await fs.readFile(safeAsset);
          const ext = path.extname(safeAsset).toLowerCase();
          res.writeHead(200, {
            "content-type": STATIC_MIME[ext] ?? "application/octet-stream",
            "cache-control": ext === ".html" ? "no-store" : "public, max-age=3600",
            "x-content-type-options": "nosniff",
          });
          res.end(buf);
        } catch {
          sendJson(res, 404, { error: "Trace Viewer asset not found." });
        }
        return;
      }

      // Official Allure 3 Awesome Report static assets (generated by `allure` CLI & embedded in Studio)
      if (req.method === "GET" && pathname === "/allure-report") {
        res.writeHead(302, { location: `/allure-report/${urlObj.search}` });
        res.end();
        return;
      }

      if (req.method === "GET" && pathname.startsWith("/allure-report/")) {
        const reportDir = resolveSafePath(runtime.workspaceRoot, ".qakit/allure-report");
        const rawRel = pathname.slice("/allure-report/".length) || "index.html";
        let safeAsset: string;
        try {
          const decodedRel = decodeURIComponent(rawRel);
          safeAsset = resolveSafePath(reportDir, decodedRel);
        } catch {
          sendJson(res, 400, { error: "Invalid allure-report asset path." });
          return;
        }
        try {
          const buf = await fs.readFile(safeAsset);
          const ext = path.extname(safeAsset).toLowerCase();
          res.writeHead(200, {
            "content-type": STATIC_MIME[ext] ?? "application/octet-stream",
            "cache-control": "no-store",
            "x-content-type-options": "nosniff",
          });
          res.end(buf);
        } catch {
          sendJson(res, 404, {
            error:
              "Allure report not generated yet. Click 'Generate Official Allure Report' first.",
          });
        }
        return;
      }

      if (req.method === "GET" && pathname === "/api/trace-file") {
        const rel = urlObj.searchParams.get("path") ?? "";
        if (!rel || !/\.zip$/i.test(rel)) {
          sendJson(res, 400, { error: 'Only Playwright ".zip" trace files can be loaded.' });
          return;
        }
        let safePath: string;
        try {
          safePath = resolveSafePath(runtime.workspaceRoot, rel);
        } catch {
          sendJson(res, 400, { error: "Invalid trace file path." });
          return;
        }
        try {
          const buf = await fs.readFile(safePath);
          res.writeHead(200, {
            "content-type": "application/zip",
            "cache-control": "no-store",
            "x-content-type-options": "nosniff",
          });
          res.end(buf);
        } catch {
          sendJson(res, 404, { error: "Trace file not found." });
        }
        return;
      }

      // --- Health ---
      if (req.method === "GET" && pathname === "/api/health") {
        let playwrightChromiumInstalled = false;
        try {
          const execPath = getPlaywrightExecutablePath("chromium");
          if (execPath) {
            await fs.access(execPath);
            playwrightChromiumInstalled = true;
          }
        } catch {
          playwrightChromiumInstalled = false;
        }
        const index = await listWorkspaceAssets(runtime.workspaceRoot);
        const appValues = Object.values(runtime.config.apps);
        const dbConfiguredCount = appValues.filter((cfg) =>
          Boolean(cfg.db || cfg.createDbAdapter),
        ).length;
        const [k6Installed, nucleiInstalled, appiumInstalled] = await Promise.all([
          checkCommandAvailable("k6"),
          checkCommandAvailable("nuclei"),
          checkCommandAvailable("appium"),
        ]);
        sendJson(res, 200, {
          status: playwrightChromiumInstalled ? "ok" : "degraded",
          nodeVersion: process.version,
          playwrightChromiumInstalled,
          appsCount: appValues.length,
          dbConfiguredCount,
          assets: {
            tests: index.tests.length,
            suites: index.suites.length,
            dataFiles: index.dataFiles.length,
          },
          plugins: {
            k6Installed,
            nucleiInstalled,
            appiumInstalled,
          },
        });
        return;
      }

      // --- Meta & Files ---
      if (req.method === "GET" && pathname === "/api/meta") {
        const apps = Object.entries(runtime.config.apps).map(([id, cfg]) => ({
          id,
          baseUrl: cfg.baseUrl,
          description: cfg.description ?? "",
          hasDb: Boolean(cfg.db || cfg.createDbAdapter),
          context: cfg.context ?? {},
        }));
        const environments = Object.keys(runtime.config.environments ?? {});
        const envBaseUrls: Record<string, Record<string, string>> = {};
        for (const [envName, envCfg] of Object.entries(runtime.config.environments ?? {})) {
          const appUrls: Record<string, string> = {};
          for (const [appId, appEnvCfg] of Object.entries(envCfg.apps ?? {})) {
            if (appEnvCfg.baseUrl) appUrls[appId] = appEnvCfg.baseUrl;
          }
          envBaseUrls[envName] = appUrls;
        }
        sendJson(res, 200, {
          workspaceRoot: runtime.workspaceRoot,
          configPath: runtime.configPath,
          apps,
          environments,
          envBaseUrls,
          recording: recorder.isRecording(),
        });
        return;
      }

      if (req.method === "GET" && pathname === "/api/files") {
        const index = await listWorkspaceAssets(runtime.workspaceRoot);
        const records = await history.list();
        const statuses: Record<string, "passed" | "failed" | "skipped"> = {};
        for (const rec of records) {
          const items =
            rec.kind === "suite" && "results" in rec.result
              ? rec.result.results
              : [rec.result as { filePath?: string; status?: "passed" | "failed" | "skipped" }];
          const runFileStatuses = new Map<string, "passed" | "failed" | "skipped">();
          for (const item of items) {
            if (!item.filePath || !item.status) continue;
            const rel = path.relative(runtime.workspaceRoot, item.filePath).replaceAll("\\", "/");
            const prev = runFileStatuses.get(rel);
            if (item.status === "failed" || !prev) {
              runFileStatuses.set(rel, item.status);
            }
          }
          for (const [rel, st] of runFileStatuses.entries()) {
            if (!statuses[rel]) {
              statuses[rel] = st;
            }
          }
        }
        sendJson(res, 200, { ...index, statuses });
        return;
      }

      if (req.method === "POST" && pathname === "/api/folders") {
        const body = await readJsonBody<{ path?: string }>(req);
        if (!body.path?.trim()) {
          sendJson(res, 400, { error: "Folder path is required." });
          return;
        }
        const created = await createWorkspaceFolder(runtime.workspaceRoot, body.path.trim());
        sendJson(res, 200, created);
        return;
      }

      if (req.method === "POST" && pathname === "/api/assets/move") {
        const body = await readJsonBody<{ from?: string; to?: string }>(req);
        if (!body.from?.trim() || !body.to?.trim()) {
          sendJson(res, 400, { error: 'Both "from" and "to" paths are required.' });
          return;
        }
        const moved = await moveOrRenameWorkspaceAsset(
          runtime.workspaceRoot,
          body.from.trim(),
          body.to.trim(),
        );
        sendJson(res, 200, moved);
        return;
      }

      if (req.method === "DELETE" && pathname === "/api/assets") {
        const rel = urlObj.searchParams.get("path") ?? "";
        if (!rel.trim()) {
          sendJson(res, 400, { error: "Asset path is required." });
          return;
        }
        const deleted = await deleteWorkspaceAsset(runtime.workspaceRoot, rel.trim());
        sendJson(res, 200, deleted);
        return;
      }

      if (req.method === "POST" && pathname === "/api/suite/add-folder") {
        const body = await readJsonBody<{ suitePath?: string; folder?: string }>(req);
        if (!body.suitePath?.trim() || !body.folder?.trim()) {
          sendJson(res, 400, { error: 'Both "suitePath" and "folder" are required.' });
          return;
        }
        const index = await listWorkspaceAssets(runtime.workspaceRoot);
        const prefix = body.folder
          .trim()
          .replaceAll("\\", "/")
          .replace(/^\/+|\/+$/g, "");
        const matching = index.tests.filter((t) => t === prefix || t.startsWith(`${prefix}/`));
        if (matching.length === 0) {
          sendJson(res, 400, { error: `No YAML tests found inside folder "${prefix}".` });
          return;
        }
        const resAdd = await addTestsToSuiteFile(
          runtime.workspaceRoot,
          body.suitePath.trim(),
          matching,
        );
        sendJson(res, 200, resAdd);
        return;
      }

      if (req.method === "GET" && pathname === "/api/actions") {
        const appId = urlObj.searchParams.get("app") ?? "";
        if (!appId || !runtime.config.apps[appId]) {
          sendJson(res, 400, { error: `Unknown or missing app "${appId}".` });
          return;
        }
        const registered = runtime.registry.listSchemasForApp(appId);
        const registeredIds = new Set(registered.map((a) => a.id));
        const optional = getOptionalPluginCatalog(registeredIds, runtime.workspaceRoot);
        sendJson(res, 200, { appId, actions: [...registered, ...optional] });
        return;
      }

      // --- 1. Dashboard (Suites + Pass/Fail Rates) ---
      if (req.method === "GET" && pathname === "/api/dashboard") {
        const files = await listWorkspaceAssets(runtime.workspaceRoot);
        const records = await history.list();

        const suites = await Promise.all(
          files.suites.sort().map(async (rel) => {
            try {
              const { filePath, suite } = await loadJsonTestSuite(runtime.workspaceRoot, rel);
              const suiteRuns = records.filter(
                (r) =>
                  r.kind === "suite" &&
                  path.resolve(r.filePath).toLowerCase() === path.resolve(filePath).toLowerCase(),
              );
              const totalPassed = suiteRuns.reduce((s, r) => s + r.passedCount, 0);
              const totalFailed = suiteRuns.reduce((s, r) => s + r.failedCount, 0);
              const totalCases = totalPassed + totalFailed;
              const passRate = totalCases > 0 ? Math.round((totalPassed / totalCases) * 100) : null;
              return {
                path: rel,
                name: suite.name,
                description: suite.description ?? "",
                testCount: suite.tests.length,
                workers: suite.workers,
                totalRuns: suiteRuns.length,
                passedCases: totalPassed,
                failedCases: totalFailed,
                passRate,
                lastStatus: suiteRuns[0]?.status ?? "never",
                lastRunAt: suiteRuns[0]?.timestamp ?? null,
              };
            } catch {
              return {
                path: rel,
                name: rel,
                description: "Invalid suite JSON",
                testCount: 0,
                workers: 1,
                totalRuns: 0,
                passedCases: 0,
                failedCases: 0,
                passRate: null,
                lastStatus: "error",
                lastRunAt: null,
              };
            }
          }),
        );

        const overallPassed = records.reduce((s, r) => s + r.passedCount, 0);
        const overallFailed = records.reduce((s, r) => s + r.failedCount, 0);
        const overallTotal = overallPassed + overallFailed;

        sendJson(res, 200, {
          counts: {
            apps: Object.keys(runtime.config.apps).length,
            tests: files.tests.length,
            suites: files.suites.length,
            dataFiles: files.dataFiles.length,
            runs: records.length,
          },
          overall: {
            passed: overallPassed,
            failed: overallFailed,
            passRate: overallTotal > 0 ? Math.round((overallPassed / overallTotal) * 100) : null,
          },
          suites,
          recentRuns: records.slice(0, 12),
        });
        return;
      }

      // --- 2. Test Case / Multi-Case YAML Asset CRUD ---
      if (req.method === "GET" && pathname === "/api/test") {
        const rel = urlObj.searchParams.get("path") ?? "";
        if (!/\.ya?ml$/i.test(rel)) {
          sendJson(res, 400, { error: "Only .yaml / .yml test files can be opened." });
          return;
        }
        const { filePath, asset, testCases } = await loadYamlTestAsset(runtime.workspaceRoot, rel);
        const rawYaml = await fs.readFile(filePath, "utf8");
        let dataKeys: string[] = [];
        if (asset.data) {
          try {
            const loadedData = await loadDataModule(runtime.workspaceRoot, asset.data, filePath);
            dataKeys = flattenKeys(loadedData);
          } catch {
            dataKeys = [];
          }
        }
        sendRawJson(res, 200, { path: rel, asset, testCase: asset, testCases, rawYaml, dataKeys });
        return;
      }

      if (req.method === "POST" && pathname === "/api/test/convert") {
        const body = await readJsonBody<{
          rawYaml?: string;
          testCase?: Record<string, unknown>;
          asset?: Record<string, unknown>;
          path?: string;
        }>(req);
        if (body.rawYaml !== undefined) {
          const parsed = parseYamlTestAsset(body.rawYaml, body.path ?? "unsaved.yaml");
          sendRawJson(res, 200, { asset: parsed, testCase: parsed, rawYaml: body.rawYaml });
          return;
        }
        const targetObj = body.asset ?? body.testCase ?? {};
        const yamlText = stringifyYaml(targetObj, { indent: 2 });
        const validated = parseYamlTestAsset(yamlText, body.path ?? "unsaved.yaml");
        sendRawJson(res, 200, { asset: validated, testCase: validated, rawYaml: yamlText });
        return;
      }

      if (req.method === "PUT" && pathname === "/api/test") {
        const body = await readJsonBody<{
          path: string;
          rawYaml?: string;
          testCase?: Record<string, unknown>;
          asset?: Record<string, unknown>;
        }>(req);
        if (!body.path || !/\.ya?ml$/i.test(body.path)) {
          sendJson(res, 400, { error: 'Path must end with ".yaml" or ".yml".' });
          return;
        }
        const safePath = resolveSafePath(runtime.workspaceRoot, body.path);
        const yamlText =
          body.rawYaml !== undefined
            ? body.rawYaml
            : stringifyYaml(body.asset ?? body.testCase ?? {}, { indent: 2 });
        const validated = parseYamlTestAsset(yamlText, safePath);
        await fs.mkdir(path.dirname(safePath), { recursive: true });
        await fs.writeFile(safePath, yamlText, "utf8");
        sendRawJson(res, 200, {
          path: body.path,
          asset: validated,
          testCase: validated,
          rawYaml: yamlText,
        });
        return;
      }

      if (req.method === "DELETE" && pathname === "/api/test") {
        const rel = urlObj.searchParams.get("path") ?? "";
        if (!/\.ya?ml$/i.test(rel)) {
          sendJson(res, 400, { error: "Only .yaml / .yml test files can be deleted." });
          return;
        }
        const safePath = resolveSafePath(runtime.workspaceRoot, rel);
        await fs.rm(safePath, { force: true });
        sendJson(res, 200, { deleted: rel });
        return;
      }

      // --- 3. Test Suite CRUD ---
      if (req.method === "GET" && pathname === "/api/suite") {
        const rel = urlObj.searchParams.get("path") ?? "";
        if (!/\.suite\.json$/i.test(rel)) {
          sendJson(res, 400, { error: 'Only "*.suite.json" files can be opened.' });
          return;
        }
        const { suite } = await loadJsonTestSuite(runtime.workspaceRoot, rel);
        sendJson(res, 200, { path: rel, suite });
        return;
      }

      if (req.method === "PUT" && pathname === "/api/suite") {
        const body = await readJsonBody<{ path: string; suite: Record<string, unknown> }>(req);
        if (!body.path || !/\.suite\.json$/i.test(body.path)) {
          sendJson(res, 400, { error: 'Suite path must end with ".suite.json".' });
          return;
        }
        const safePath = resolveSafePath(runtime.workspaceRoot, body.path);
        const jsonText = `${JSON.stringify(body.suite ?? {}, null, 2)}\n`;
        const validated = parseJsonTestSuite(jsonText, safePath);
        await fs.mkdir(path.dirname(safePath), { recursive: true });
        await fs.writeFile(safePath, jsonText, "utf8");
        sendJson(res, 200, { path: body.path, suite: validated });
        return;
      }

      if (req.method === "DELETE" && pathname === "/api/suite") {
        const rel = urlObj.searchParams.get("path") ?? "";
        if (!/\.suite\.json$/i.test(rel)) {
          sendJson(res, 400, { error: 'Only "*.suite.json" files can be deleted.' });
          return;
        }
        const safePath = resolveSafePath(runtime.workspaceRoot, rel);
        await fs.rm(safePath, { force: true });
        sendJson(res, 200, { deleted: rel });
        return;
      }

      // --- 4. Test Data CRUD (Visual Object + Raw Code) ---
      if (req.method === "GET" && pathname === "/api/data") {
        const rel = urlObj.searchParams.get("path") ?? "";
        if (!/\.data\.(js|ts|mjs)$/i.test(rel)) {
          sendJson(res, 400, { error: 'Only "*.data.js", "*.data.ts", or "*.data.mjs" allowed.' });
          return;
        }
        const safePath = resolveSafePath(runtime.workspaceRoot, rel);
        const content = await fs.readFile(safePath, "utf8");
        let keys: string[] = [];
        let preview: unknown = null;
        let structured: Record<string, unknown> | null = null;
        let isDynamicSource = true;
        const trimmedContent = content.trim();
        const staticMatch =
          /^export\s+default\s+\(\s*\)\s*=>\s*\(([\s\S]*)\)\s*;?$/.exec(trimmedContent) ??
          /^export\s+default\s+(\{[\s\S]*\})\s*;?$/.exec(trimmedContent);
        if (staticMatch?.[1]) {
          try {
            const parsed = JSON.parse(staticMatch[1]) as unknown;
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
              isDynamicSource = false;
            }
          } catch {
            isDynamicSource = true;
          }
        }
        try {
          const loaded = await loadDataModule(runtime.workspaceRoot, rel);
          keys = flattenKeys(loaded);
          preview = redactSecrets(loaded);
          structured = loaded;
          if (
            staticMatch?.[1] &&
            loaded &&
            typeof loaded === "object" &&
            !Array.isArray(loaded) &&
            !/\b(process\.env|fetch\s*\(|Math\.random|Date\.now|crypto\.|fs\.)/.test(staticMatch[1])
          ) {
            isDynamicSource = false;
          }
        } catch (err) {
          preview = { error: err instanceof Error ? err.message : String(err) };
        }
        res.writeHead(200, {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        });
        res.end(JSON.stringify({ path: rel, content, keys, preview, structured, isDynamicSource }));
        return;
      }

      if (req.method === "PUT" && pathname === "/api/data") {
        const body = await readJsonBody<{
          path: string;
          content?: string;
          dataObject?: unknown;
        }>(req);
        if (!body.path || !/\.data\.(js|ts|mjs)$/i.test(body.path)) {
          sendJson(res, 400, { error: 'Data file path must end with ".data.ts" or ".data.js".' });
          return;
        }
        let fileContent: string;
        if (body.content !== undefined) {
          fileContent = body.content;
        } else {
          if (
            !body.dataObject ||
            typeof body.dataObject !== "object" ||
            Array.isArray(body.dataObject)
          ) {
            sendJson(res, 400, {
              error: '"dataObject" must be a plain JSON object when "content" is omitted.',
            });
            return;
          }
          fileContent = `export default () => (${JSON.stringify(body.dataObject, null, 2)});\n`;
        }
        const safePath = resolveSafePath(runtime.workspaceRoot, body.path);
        await fs.mkdir(path.dirname(safePath), { recursive: true });
        await fs.writeFile(safePath, fileContent, "utf8");
        sendJson(res, 200, { path: body.path, saved: true, content: fileContent });
        return;
      }

      if (req.method === "DELETE" && pathname === "/api/data") {
        const rel = urlObj.searchParams.get("path") ?? "";
        if (!/\.data\.(js|ts|mjs)$/i.test(rel)) {
          sendJson(res, 400, { error: 'Only "*.data.js", "*.data.ts", or "*.data.mjs" allowed.' });
          return;
        }
        const safePath = resolveSafePath(runtime.workspaceRoot, rel);
        await fs.rm(safePath, { force: true });
        sendJson(res, 200, { deleted: rel });
        return;
      }

      if (req.method === "GET" && pathname === "/api/data-keys") {
        const rel = urlObj.searchParams.get("path") ?? "";
        if (!/\.data\.(js|ts|mjs)$/i.test(rel)) {
          sendJson(res, 400, {
            error: 'Only "*.data.js", "*.data.ts", or "*.data.mjs" modules can be inspected.',
          });
          return;
        }
        const relativeTo = urlObj.searchParams.get("relativeTo") ?? undefined;
        const baseFile = relativeTo
          ? resolveSafePath(runtime.workspaceRoot, relativeTo)
          : undefined;
        const loaded = await loadDataModule(runtime.workspaceRoot, rel, baseFile);
        sendJson(res, 200, { keys: flattenKeys(loaded) });
        return;
      }

      // --- 5. Read-Only Database Explorer ---
      if (req.method === "GET" && pathname === "/api/db/tables") {
        const appId = urlObj.searchParams.get("app") ?? "";
        const db = runtime.createDbAdapterForApp(appId);
        if (!db) {
          sendJson(res, 200, { appId, configured: false, tables: [], dialect: null });
          return;
        }
        try {
          let tables: string[];
          if (db.listTables) {
            tables = await db.listTables();
          } else {
            let rows: Record<string, unknown>[];
            try {
              rows = await db.queryAll(
                "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
              );
            } catch {
              rows = await db.queryAll(
                "SELECT table_name AS name FROM information_schema.tables WHERE table_schema NOT IN ('information_schema', 'pg_catalog', 'mysql', 'performance_schema', 'sys') ORDER BY table_name",
              );
            }
            tables = rows.map((r) => String(r.name));
          }
          sendJson(res, 200, {
            appId,
            configured: true,
            dialect: db.dialect ?? "sqlite",
            maxRows: db.maxRows ?? 1000,
            tables,
          });
        } finally {
          await db.close();
        }
        return;
      }

      if (req.method === "GET" && pathname === "/api/db/columns") {
        const appId = urlObj.searchParams.get("app") ?? "";
        const table = urlObj.searchParams.get("table") ?? "";
        if (!table.trim()) {
          sendJson(res, 400, { error: "Table name is required." });
          return;
        }
        const db = runtime.createDbAdapterForApp(appId);
        if (!db) {
          sendJson(res, 400, { error: `No read-only database configured for app "${appId}".` });
          return;
        }
        try {
          const columns = db.describeTable ? await db.describeTable(table) : [];
          sendJson(res, 200, { appId, table, dialect: db.dialect ?? "sqlite", columns });
        } finally {
          await db.close();
        }
        return;
      }

      if (req.method === "POST" && pathname === "/api/db/query") {
        const body = await readJsonBody<{ appId: string; sql: string; params?: unknown[] }>(req);
        if (typeof body.sql !== "string" || !body.sql.trim()) {
          sendJson(res, 400, { error: "Query string is required." });
          return;
        }
        const db = runtime.createDbAdapterForApp(body.appId);
        if (!db) {
          sendJson(res, 400, {
            error: `No read-only database configured for app "${body.appId}".`,
          });
          return;
        }
        try {
          if (db.dialect !== "mongodb") {
            assertReadOnlySql(body.sql);
          }
          const rows = await db.queryAll(body.sql, body.params ?? []);
          const capped = rows.slice(0, 200);
          const colSet = new Set<string>();
          for (const row of capped) {
            if (row && typeof row === "object") {
              for (const k of Object.keys(row)) colSet.add(k);
            }
          }
          const columns = [...colSet];
          sendJson(res, 200, {
            dialect: db.dialect ?? "sqlite",
            columns,
            rows: capped,
            totalRows: rows.length,
            truncated: rows.length > 200,
          });
        } catch (err) {
          sendJson(res, 400, { error: err instanceof Error ? err.message : String(err) });
        } finally {
          await db.close();
        }
        return;
      }

      // --- 6. Config Inspector ---
      if (req.method === "GET" && pathname === "/api/config") {
        let rawConfig = "";
        try {
          rawConfig = await fs.readFile(runtime.configPath, "utf8");
        } catch {
          rawConfig = "// Config loaded programmatically";
        }
        const apps = Object.entries(runtime.config.apps).map(([id, cfg]) => ({
          id,
          baseUrl: cfg.baseUrl,
          description: cfg.description ?? "",
          context: cfg.context ?? {},
          db: cfg.db ?? null,
          dbType: cfg.db?.type ?? (cfg.createDbAdapter ? "custom/plugin" : null),
          capabilities: cfg.capabilities ?? null,
          domainPacks: runtime.registry.getDomainPacksForApp(id).map((p) => ({
            domain: p.domain,
            description: p.description ?? "",
            capabilities: p.capabilities ?? [],
            presetCount: Object.keys(p.presets ?? {}).length,
          })),
          actionCount: runtime.registry.getForApp(id).length,
        }));
        const allActions = runtime.registry.getAll().map((a) => ({
          id: a.id,
          scope: a.scope,
          description: a.description,
          capability: a.capability ?? inferActionCapability(a),
          label: a.label ?? a.id,
          riskLevel: a.riskLevel ?? "safe",
          enabled: true,
        }));
        const registeredIds = new Set(allActions.map((a) => a.id));
        const optionalCatalog = getOptionalPluginCatalog(registeredIds, runtime.workspaceRoot);

        const activePluginIds = new Set((runtime.config.plugins ?? []).map((p) => p.id));
        const availablePlugins = OPTIONAL_PLUGIN_SPECS.map((spec) => ({
          package: spec.package,
          id: spec.id,
          label: spec.label,
          installed: isPackageResolvable(runtime.workspaceRoot, spec.package),
          enabled:
            activePluginIds.has(spec.package) ||
            activePluginIds.has(spec.id) ||
            allActions.some((a) => a.capability === spec.id),
          installCmd: `pnpm add -D ${spec.package}`,
        }));
        const [hasK6, hasNuclei, hasAppium] = await Promise.all([
          checkCommandAvailable("k6"),
          checkCommandAvailable("nuclei"),
          checkCommandAvailable("appium"),
        ]);
        sendRawJson(res, 200, {
          configPath: runtime.configPath,
          workspaceRoot: runtime.workspaceRoot,
          apps,
          environments: runtime.config.environments ?? {},
          actions: [...allActions, ...optionalCatalog],
          enabledActionCount: allActions.length,
          availablePlugins,
          limits: resolveLimits(runtime.config.limits, { origin: "studio" }),
          plugins: { k6: hasK6, nuclei: hasNuclei, appium: hasAppium },
          registeredPlugins: (runtime.config.plugins ?? []).map((p) => ({
            name: p.id,
            actionCount: p.actions?.length ?? 0,
          })),
          rawConfig,
        });
        return;
      }

      if (req.method === "PUT" && pathname === "/api/config") {
        const body = await readJsonBody<{
          rawConfig?: string;
          patch?: {
            upsertApp?: { id: string; baseUrl: string; description?: string };
            removeApp?: string;
            upsertEnv?: { name: string; apps: Record<string, { baseUrl: string }> };
            removeEnv?: string;
            togglePlugin?: { package: string; enabled: boolean; serverUrl?: string };
          };
        }>(req);
        const safeCfg = resolveSafePath(
          runtime.workspaceRoot,
          path.relative(runtime.workspaceRoot, runtime.configPath) || "qakit.config.ts",
        );
        let nextRaw = body.rawConfig;
        if (nextRaw === undefined && body.patch) {
          const curRaw = await fs.readFile(safeCfg, "utf8").catch(() => "");
          const appsCopy: Record<string, { baseUrl: string; description?: string }> = {};
          for (const [id, cfg] of Object.entries(runtime.config.apps)) {
            appsCopy[id] = {
              baseUrl: cfg.baseUrl,
              ...(cfg.description ? { description: cfg.description } : {}),
            };
          }
          if (body.patch.upsertApp) {
            const { id, baseUrl, description } = body.patch.upsertApp;
            if (!/^[a-zA-Z0-9_-]+$/.test(id) || !baseUrl.trim()) {
              sendJson(res, 400, { error: "Valid app id and baseUrl are required." });
              return;
            }
            appsCopy[id] = {
              ...(appsCopy[id] ?? {}),
              baseUrl: baseUrl.trim(),
              ...(description?.trim() ? { description: description.trim() } : {}),
            };
          }
          if (body.patch.removeApp) {
            delete appsCopy[body.patch.removeApp];
          }
          const envsCopy: Record<string, { apps?: Record<string, { baseUrl?: string }> }> =
            JSON.parse(JSON.stringify(runtime.config.environments ?? {}));
          if (body.patch.upsertEnv) {
            const { name, apps: envApps } = body.patch.upsertEnv;
            if (!/^[a-zA-Z0-9_-]+$/.test(name)) {
              sendJson(res, 400, { error: "Valid environment name is required." });
              return;
            }
            envsCopy[name] = { ...(envsCopy[name] ?? {}), apps: envApps };
          }
          if (body.patch.removeEnv) {
            delete envsCopy[body.patch.removeEnv];
          }
          if (body.patch.togglePlugin !== undefined) {
            const tp = body.patch.togglePlugin;
            if (
              !tp ||
              typeof tp !== "object" ||
              typeof tp.package !== "string" ||
              typeof tp.enabled !== "boolean"
            ) {
              sendJson(res, 400, {
                error: "togglePlugin requires string package and boolean enabled.",
              });
              return;
            }
            if (tp.serverUrl !== undefined && typeof tp.serverUrl !== "string") {
              sendJson(res, 400, { error: "togglePlugin.serverUrl must be a string." });
              return;
            }
            if (typeof tp.serverUrl === "string" && tp.serverUrl.trim()) {
              try {
                const parsed = new URL(tp.serverUrl.trim());
                if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
                  throw new Error("invalid protocol");
                }
              } catch {
                sendJson(res, 400, {
                  error: "togglePlugin.serverUrl must be a valid http:// or https:// URL.",
                });
                return;
              }
            }
            const spec = OPTIONAL_PLUGIN_SPECS.find((s) => s.package === tp.package);
            if (!spec) {
              sendJson(res, 400, { error: `Unknown plugin package "${tp.package}".` });
              return;
            }
            if (tp.enabled && !isPackageResolvable(runtime.workspaceRoot, spec.package)) {
              sendJson(res, 400, {
                error: `Package "${spec.package}" is not installed. Run: pnpm add -D ${spec.package}`,
              });
              return;
            }
            let patched = curRaw;
            const importLine = `import { ${spec.importName} } from "${spec.package}";`;
            const callExpr =
              spec.id === "mobile" && typeof tp.serverUrl === "string" && tp.serverUrl.trim()
                ? `mobilePlugin({ serverUrl: ${JSON.stringify(tp.serverUrl.trim())} })`
                : spec.defaultInit;
            if (tp.enabled) {
              if (!patched.includes(spec.package)) {
                patched = `${importLine}\n${patched}`;
              }
              if (!patched.includes(`${spec.importName}(`)) {
                if (/plugins\s*:\s*\[/.test(patched)) {
                  patched = patched.replace(/plugins\s*:\s*\[/, (m) => `${m}\n    ${callExpr},`);
                } else if (/defineConfig\s*\(\s*\{/.test(patched)) {
                  patched = patched.replace(
                    /defineConfig\s*\(\s*\{/,
                    (m) => `${m}\n  plugins: [${callExpr}],`,
                  );
                } else {
                  sendJson(res, 400, {
                    error:
                      "Could not auto-patch qakit.config.ts (expected defineConfig({ ... }) or plugins: [...]). Edit it in Advanced Raw Config.",
                  });
                  return;
                }
              }
            } else {
              // Remove import specifier safely even when grouped with other specifiers
              const pkgEsc = spec.package.replace("/", "\\/");
              patched = patched.replace(
                new RegExp(`^import\\s+\\{([^}]*)\\}\\s+from\\s+["']${pkgEsc}["'];?\\r?\\n?`, "gm"),
                (_full, specsRaw: string) => {
                  const kept = specsRaw
                    .split(",")
                    .map((s) => s.trim())
                    .filter((s) => s && s !== spec.importName);
                  return kept.length
                    ? `import { ${kept.join(", ")} } from "${spec.package}";\n`
                    : "";
                },
              );
              // Remove balanced-paren plugin call
              const callRe = new RegExp(`\\s*${spec.importName}\\s*\\(`);
              let cm = callRe.exec(patched);
              while (cm) {
                let depth = 0;
                let end = -1;
                for (let i = cm.index + cm[0].length - 1; i < patched.length; i++) {
                  const ch = patched[i]!;
                  if (ch === "(") depth++;
                  else if (ch === ")") {
                    depth--;
                    if (depth === 0) {
                      end = i + 1;
                      if (patched[end] === ",") end++;
                      break;
                    }
                  }
                }
                if (end === -1) break;
                patched = patched.slice(0, cm.index) + patched.slice(end);
                cm = callRe.exec(patched);
              }
            }
            nextRaw = patched;
          } else {
            // Patch apps / environments blocks cleanly if present, or fall back to clean defineConfig
            const hasCustomHooks = /actions\s*:|createDbAdapter\s*:|plugins\s*:/.test(curRaw);
            if (hasCustomHooks) {
              const replaceConfigBlock = (
                source: string,
                propName: string,
                valueLiteral: string | null,
              ): { updated: string; found: boolean } => {
                const re = new RegExp(`\\b${propName}\\s*:\\s*\\{`);
                const match = re.exec(source);
                if (!match) return { updated: source, found: false };
                const openIdx = match.index + match[0].length - 1;
                let depth = 0;
                let quote: string | null = null;
                let escaped = false;
                let closeIdx = -1;
                for (let i = openIdx; i < source.length; i++) {
                  const ch = source[i]!;
                  if (escaped) {
                    escaped = false;
                    continue;
                  }
                  if (quote) {
                    if (ch === "\\") escaped = true;
                    else if (ch === quote) quote = null;
                    continue;
                  }
                  if (ch === '"' || ch === "'" || ch === "`") {
                    quote = ch;
                    continue;
                  }
                  if (ch === "{") depth++;
                  else if (ch === "}") {
                    depth--;
                    if (depth === 0) {
                      closeIdx = i;
                      break;
                    }
                  }
                }
                if (closeIdx === -1) return { updated: source, found: false };
                let endIdx = closeIdx + 1;
                if (valueLiteral === null) {
                  if (source[endIdx] === ",") endIdx++;
                  const lineStart = source.lastIndexOf("\n", match.index);
                  const prefix = source.slice(lineStart + 1, match.index);
                  const startIdx = /^\s*$/.test(prefix) ? lineStart + 1 : match.index;
                  if (source[endIdx] === "\r") endIdx++;
                  if (source[endIdx] === "\n") endIdx++;
                  return { updated: source.slice(0, startIdx) + source.slice(endIdx), found: true };
                }
                return {
                  updated: `${source.slice(0, match.index)}${propName}: ${valueLiteral}${source.slice(endIdx)}`,
                  found: true,
                };
              };

              let patched = curRaw;
              if (body.patch.upsertApp || body.patch.removeApp) {
                const appsJson = JSON.stringify(appsCopy, null, 2).replace(/\n/g, "\n  ");
                const resApps = replaceConfigBlock(patched, "apps", appsJson);
                patched = resApps.updated;
              }
              if (body.patch.upsertEnv || body.patch.removeEnv) {
                const hasEnvs = Object.keys(envsCopy).length > 0;
                if (hasEnvs) {
                  const envJson = JSON.stringify(envsCopy, null, 2).replace(/\n/g, "\n  ");
                  const resEnvs = replaceConfigBlock(patched, "environments", envJson);
                  if (resEnvs.found) {
                    patched = resEnvs.updated;
                  } else {
                    patched = patched.replace(
                      /\}\s*\)\s*;?\s*$/,
                      `  environments: ${envJson},\n});\n`,
                    );
                  }
                } else {
                  patched = replaceConfigBlock(patched, "environments", null).updated;
                }
              }
              nextRaw = patched;
            } else {
              nextRaw = [
                'import { defineConfig } from "@qakit-pw/core";',
                "",
                `export default defineConfig(${JSON.stringify({ apps: appsCopy, ...(Object.keys(envsCopy).length ? { environments: envsCopy } : {}) }, null, 2)});`,
                "",
              ].join("\n");
            }
          }
        }
        if (typeof nextRaw !== "string" || !nextRaw.trim()) {
          sendJson(res, 400, { error: "rawConfig or patch is required." });
          return;
        }
        const prevRaw = await fs.readFile(safeCfg, "utf8").catch(() => "");
        await fs.writeFile(safeCfg, nextRaw, "utf8");
        try {
          const reloadedRt = await loadQakitConfig(safeCfg);
          Object.assign(runtime, reloadedRt);
          sendJson(res, 200, { saved: true, reloaded: true });
        } catch (err) {
          if (prevRaw) await fs.writeFile(safeCfg, prevRaw, "utf8");
          sendJson(res, 400, {
            error: `Config reload failed (reverted): ${err instanceof Error ? err.message : String(err)}`,
          });
        }
        return;
      }

      // --- 6b. .env Manager ---
      if (req.method === "GET" && pathname === "/api/env") {
        const fileName = urlObj.searchParams.get("file") ?? ".env";
        if (!/^\.env(\.[a-zA-Z0-9_-]+)?$/.test(fileName)) {
          sendJson(res, 400, { error: 'Only ".env" or ".env.<name>" files are allowed.' });
          return;
        }
        const safePath = resolveSafePath(runtime.workspaceRoot, fileName);
        let raw = "";
        try {
          raw = await fs.readFile(safePath, "utf8");
        } catch {
          raw = "";
        }
        const parsed = parseDotEnv(raw);
        const entries = Object.entries(parsed).map(([key, value]) => ({
          key,
          value,
          isSecret: /(pass(word)?|secret|token|key|auth|cookie|credential)/i.test(key),
        }));
        res.writeHead(200, {
          "content-type": "application/json; charset=utf-8",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        });
        res.end(JSON.stringify({ file: fileName, entries }));
        return;
      }

      if (req.method === "PUT" && pathname === "/api/env") {
        const body = await readJsonBody<{
          file?: string;
          entries: Array<{ key: string; value: string }>;
        }>(req);
        const fileName = body.file ?? ".env";
        if (!/^\.env(\.[a-zA-Z0-9_-]+)?$/.test(fileName)) {
          sendJson(res, 400, { error: 'Only ".env" or ".env.<name>" files are allowed.' });
          return;
        }
        const safePath = resolveSafePath(runtime.workspaceRoot, fileName);
        const lines: string[] = [];
        for (const item of body.entries ?? []) {
          const k = (item.key ?? "").trim();
          if (!k) continue;
          if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(k)) {
            sendJson(res, 400, {
              error: `Invalid .env key "${k}". Use letters, numbers, and underscores only.`,
            });
            return;
          }
          const v = String(item.value ?? "");
          const needsQuotes = /[\s#"']/.test(v);
          lines.push(`${k}=${needsQuotes ? JSON.stringify(v) : v}`);
        }
        await fs.writeFile(safePath, `${lines.join("\n")}\n`, "utf8");
        sendJson(res, 200, { file: fileName, saved: true, count: lines.length });
        return;
      }

      if (req.method === "GET" && pathname === "/api/env/keys") {
        const envName = urlObj.searchParams.get("env") || undefined;
        if (envName && !/^[a-zA-Z0-9_-]+$/.test(envName)) {
          sendJson(res, 400, {
            error: `Invalid env name "${envName}". Use letters, numbers, hyphens, and underscores only.`,
          });
          return;
        }
        const dotEnv = loadWorkspaceDotEnv(runtime.workspaceRoot, envName);
        const cfgEnv = envName ? (runtime.config.environments?.[envName]?.env ?? {}) : {};
        const keys = Array.from(new Set([...Object.keys(dotEnv), ...Object.keys(cfgEnv)]))
          .sort()
          .map((k) => `$env.${k}`);
        sendJson(res, 200, { keys });
        return;
      }

      // --- 7. Recording (Genuine Playwright Codegen -> YAML) ---
      if (req.method === "POST" && pathname === "/api/recorder/start") {
        const body = await readJsonBody<{
          appId: string;
          url?: string;
          env?: string;
          browser?: string;
        }>(req);
        const started = await recorder.start(body);
        sendJson(res, 200, started);
        return;
      }

      if (req.method === "GET" && pathname === "/api/recorder/steps") {
        const snap = await recorder.readCurrentSteps();
        sendJson(res, 200, snap);
        return;
      }

      if (req.method === "POST" && pathname === "/api/recorder/stop") {
        const stopped = await recorder.stop();
        sendJson(res, 200, { recording: false, ...stopped });
        return;
      }

      // --- 8. Report & Execution Stream ---
      if (req.method === "GET" && pathname === "/api/reports") {
        const records = await history.list();
        sendJson(res, 200, { reports: records });
        return;
      }

      if (req.method === "DELETE" && pathname === "/api/reports") {
        const id = urlObj.searchParams.get("id");
        if (id) {
          const removed = await history.remove(id);
          sendJson(res, 200, { removed, id });
        } else {
          await history.clear();
          sendJson(res, 200, { cleared: true });
        }
        return;
      }

      if (req.method === "GET" && pathname === "/api/reports/json") {
        const id = urlObj.searchParams.get("id") ?? "";
        const records = await history.list();
        const found = records.find((r) => r.id === id);
        if (!found) {
          sendJson(res, 404, { error: "Report record not found." });
          return;
        }
        const safeName = found.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "report";
        res.writeHead(200, {
          "content-type": "application/json; charset=utf-8",
          "content-disposition": `attachment; filename="qakit-report-${safeName}.json"`,
          "cache-control": "no-store",
        });
        res.end(formatJsonReport(found.result));
        return;
      }

      if (req.method === "GET" && pathname === "/api/reports/junit") {
        const id = urlObj.searchParams.get("id") ?? "";
        const records = await history.list();
        const found = records.find((r) => r.id === id);
        if (!found) {
          sendJson(res, 404, { error: "Report record not found." });
          return;
        }
        const safeName = found.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "report";
        res.writeHead(200, {
          "content-type": "application/xml; charset=utf-8",
          "content-disposition": `attachment; filename="qakit-junit-${safeName}.xml"`,
          "cache-control": "no-store",
        });
        res.end(formatJunitXmlReport(found.result));
        return;
      }

      if (req.method === "GET" && pathname === "/api/reports/html") {
        const id = urlObj.searchParams.get("id") ?? "";
        const records = await history.list();
        const found = records.find((r) => r.id === id);
        if (!found) {
          sendJson(res, 404, { error: "Report record not found." });
          return;
        }
        const html = formatHtmlReport(found.result);
        const safeName = found.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "report";
        res.writeHead(200, {
          "content-type": "text/html; charset=utf-8",
          "content-disposition": `attachment; filename="qakit-report-${safeName}.html"`,
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        });
        res.end(html);
        return;
      }

      if (req.method === "GET" && pathname === "/api/reports/sarif") {
        const id = urlObj.searchParams.get("id") ?? "";
        const records = await history.list();
        const found = records.find((r) => r.id === id);
        if (!found) {
          sendJson(res, 404, { error: "Report record not found." });
          return;
        }
        const sarif = formatSarifReport(found.result);
        const safeName = found.id.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "report";
        res.writeHead(200, {
          "content-type": "application/sarif+json; charset=utf-8",
          "content-disposition": `attachment; filename="qakit-security-${safeName}.sarif.json"`,
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        });
        res.end(sarif);
        return;
      }

      if (req.method === "POST" && pathname === "/api/reports/allure") {
        const body = await readJsonBody<{ id?: string; generateHtml?: boolean }>(req);
        const records = await history.list();
        const found = body.id ? records.find((r) => r.id === body.id) : records[0];
        if (!found) {
          sendJson(res, 404, { error: "Report record not found." });
          return;
        }
        const resultsDir = resolveSafePath(runtime.workspaceRoot, ".qakit/allure-results");
        const reportDir = resolveSafePath(runtime.workspaceRoot, ".qakit/allure-report");
        const summary = await writeAllureResults(found.result, resultsDir, { clean: true });

        let reportUrl: string | undefined;
        if (body.generateHtml !== false) {
          const allureCli = resolveAllureCliScript(runtime.workspaceRoot);
          await fs.rm(reportDir, { recursive: true, force: true });
          const allureArgs = [
            "awesome",
            resultsDir,
            "--output",
            reportDir,
            "--report-name",
            found.name,
          ];
          if (allureCli) {
            await execFileAsync(process.execPath, [allureCli, ...allureArgs], {
              cwd: runtime.workspaceRoot,
              timeout: 45_000,
              windowsHide: true,
            });
          } else {
            const npxCandidates = [
              path.join(path.dirname(process.execPath), "node_modules", "npm", "bin", "npx-cli.js"),
              path.join(
                path.dirname(process.execPath),
                "..",
                "lib",
                "node_modules",
                "npm",
                "bin",
                "npx-cli.js",
              ),
            ];
            let npxCli: string | undefined;
            for (const candidate of npxCandidates) {
              try {
                await fs.access(candidate);
                npxCli = candidate;
                break;
              } catch {
                // Try next npx-cli location
              }
            }
            try {
              if (!npxCli) throw new Error("npx-cli.js not found");
              await execFileAsync(process.execPath, [npxCli, "--yes", "allure", ...allureArgs], {
                cwd: runtime.workspaceRoot,
                timeout: 90_000,
                windowsHide: true,
              });
            } catch {
              sendJson(res, 422, {
                error:
                  'Optional package "allure" is not installed and npx fallback failed. Run "npm i -D allure" (or "npx allure serve .qakit/allure-results") to generate Official Allure 3 HTML reports.',
                relativeDir: ".qakit/allure-results",
                command: "npx allure serve .qakit/allure-results",
              });
              return;
            }
          }
          reportUrl = `/allure-report/index.html?v=${Date.now()}`;
        }

        sendJson(res, 200, {
          ...summary,
          relativeDir: ".qakit/allure-results",
          reportDir: ".qakit/allure-report",
          reportUrl,
          command: "npx allure serve .qakit/allure-results",
        });
        return;
      }

      if (req.method === "POST" && pathname === "/api/reports/trace") {
        const body = await readJsonBody<{ path?: string }>(req);
        const rel = body.path ?? "";
        if (!rel || !/\.zip$/i.test(rel)) {
          sendJson(res, 400, { error: 'Only Playwright ".zip" trace files can be opened.' });
          return;
        }
        const safePath = resolveSafePath(runtime.workspaceRoot, rel);
        try {
          await fs.access(safePath);
        } catch {
          sendJson(res, 404, { error: `Trace file not found: ${rel}` });
          return;
        }
        const require = createRequire(import.meta.url);
        const pwPkgJson = require.resolve("playwright/package.json");
        const pwCli = path.join(path.dirname(pwPkgJson), "cli.js");
        const child = spawn(process.execPath, [pwCli, "show-trace", safePath], {
          cwd: runtime.workspaceRoot,
          detached: true,
          windowsHide: false,
          stdio: "ignore",
          shell: false,
        });
        child.on("error", () => {});
        child.unref();
        sendJson(res, 200, { launched: true, tracePath: safePath });
        return;
      }

      if (req.method === "POST" && pathname === "/api/actions/scaffold") {
        const body = await readJsonBody<{
          appId?: string;
          actionName?: string;
          description?: string;
        }>(req);
        const appId = (body.appId ?? "").trim();
        const actionName = (body.actionName ?? "").trim();
        if (!/^[a-zA-Z0-9_-]+$/.test(appId) || !/^[a-zA-Z0-9_-]+$/.test(actionName)) {
          sendJson(res, 400, {
            error:
              'appId and actionName may only contain letters, numbers, hyphens, and underscores (e.g. "storefront", "checkout").',
          });
          return;
        }
        if (!runtime.config.apps[appId]) {
          sendJson(res, 400, { error: `Unknown app "${appId}".` });
          return;
        }
        const relPath = `actions/${appId}.${actionName}.action.ts`;
        const safePath = resolveSafePath(runtime.workspaceRoot, relPath);
        const exists = await fs
          .access(safePath)
          .then(() => true)
          .catch(() => false);
        if (exists) {
          sendJson(res, 409, { error: `Action file "${relPath}" already exists.` });
          return;
        }
        const rawExport = `${appId}_${actionName}_action`.replace(/[^a-zA-Z0-9_]/g, "_");
        const exportName = /^[0-9]/.test(rawExport) ? `_${rawExport}` : rawExport;
        const descJson = JSON.stringify(
          body.description ?? `Custom ${appId} action: ${actionName}`,
        );
        const content = `import { defineAction } from "@qakit-pw/core";
import { z } from "zod";

export const ${exportName} = defineAction({
  id: "${appId}.${actionName}",
  scope: "${appId}",
  description: ${descJson},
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
        await fs.mkdir(path.dirname(safePath), { recursive: true });
        await fs.writeFile(safePath, content, "utf8");
        sendJson(res, 200, {
          created: relPath,
          exportName,
          actionId: `${appId}.${actionName}`,
          hint: `Import { ${exportName} } in qakit.config.ts and add it to "actions".`,
        });
        return;
      }

      if (req.method === "GET" && pathname === "/api/artifact") {
        const rel = urlObj.searchParams.get("path") ?? "";
        if (!/\.(png|jpe?g)$/i.test(rel)) {
          sendJson(res, 400, { error: "Only .png / .jpg / .jpeg artifacts can be previewed." });
          return;
        }
        const safePath = resolveSafePath(runtime.workspaceRoot, rel);
        let buf: Buffer;
        try {
          buf = await fs.readFile(safePath);
        } catch (err) {
          if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
            sendJson(res, 404, { error: "Artifact file not found." });
            return;
          }
          throw err;
        }
        res.writeHead(200, {
          "content-type": /\.png$/i.test(rel) ? "image/png" : "image/jpeg",
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        });
        res.end(buf);
        return;
      }

      if (req.method === "POST" && pathname === "/api/assets/duplicate") {
        const body = await readJsonBody<{ from?: string; to?: string }>(req);
        if (!body.from || !body.to) {
          sendJson(res, 400, { error: "from and to are required." });
          return;
        }
        const isAllowedAsset = (p: string) =>
          /\.(ya?ml|suite\.json|data\.(js|ts|mjs))$/i.test(p) &&
          !/(^|[\\/])(\.git|node_modules|\.qakit|\.env(\..*)?|qakit\.config\.[^\\/]+|package\.json)([\\/]|$)/i.test(
            p,
          );
        if (!isAllowedAsset(body.from) || !isAllowedAsset(body.to)) {
          sendJson(res, 400, {
            error:
              "Only workspace test (*.yaml), suite (*.suite.json), and data (*.data.js/ts/mjs) files can be duplicated.",
          });
          return;
        }
        const fromAbs = resolveSafePath(runtime.workspaceRoot, body.from);
        const toAbs = resolveSafePath(runtime.workspaceRoot, body.to);
        const exists = await fs
          .access(toAbs)
          .then(() => true)
          .catch(() => false);
        if (exists) {
          sendJson(res, 409, { error: `Destination "${body.to}" already exists.` });
          return;
        }
        await fs.mkdir(path.dirname(toAbs), { recursive: true });
        await fs.copyFile(fromAbs, toAbs);
        sendJson(res, 200, { duplicated: true, to: body.to });
        return;
      }

      // --- Ad-hoc API Request Runner (Postman-style Send) ---
      if (req.method === "POST" && pathname === "/api/api-send") {
        const body = await readJsonBody<{
          appId?: string;
          env?: string;
          testPath?: string;
          method?: string;
          url?: string;
          pathParams?: Record<string, string | number>;
          params?: Record<string, string | number | boolean>;
          headers?: Record<string, string>;
          auth?: {
            type?: string;
            token?: string;
            username?: string;
            password?: string;
            headerName?: string;
            value?: string;
          };
          body?: unknown;
          form?: Record<string, string | number | boolean>;
          multipart?: Record<string, string | number | boolean>;
          timeoutMs?: number;
          maxRedirects?: number;
        }>(req);
        const appCfg =
          (body.appId && runtime.config.apps[body.appId]) || Object.values(runtime.config.apps)[0];
        const envCfg = body.env ? runtime.config.environments?.[body.env] : undefined;
        const envApp = body.appId ? envCfg?.apps?.[body.appId] : undefined;
        const baseURL = envApp?.baseUrl ?? appCfg?.baseUrl ?? "http://127.0.0.1";
        const envVars = await runtime.resolveEnvVars(body.env);
        let dataCtx: Record<string, unknown> = {};
        if (body.testPath) {
          try {
            const loadedAsset = await loadYamlTestAsset(runtime.workspaceRoot, body.testPath);
            const dataRef = loadedAsset.testCases[0]?.data;
            if (dataRef) {
              dataCtx = await loadDataModule(runtime.workspaceRoot, dataRef, loadedAsset.filePath);
            }
          } catch {
            // Best-effort data resolution
          }
        }
        const resolvedReq = resolveTemplateValue(
          {
            url: body.url ?? "/",
            pathParams: body.pathParams,
            params: body.params,
            headers: body.headers,
            auth: body.auth,
            body: body.body,
            form: body.form,
            multipart: body.multipart,
          },
          { data: dataCtx, vars: {}, env: envVars },
          { filePath: runtime.configPath, stepIndex: 0, actionId: "api.request" },
        ) as typeof body;
        let resolvedUrl = resolvedReq.url ?? "/";
        if (resolvedReq.pathParams) {
          for (const [key, val] of Object.entries(resolvedReq.pathParams)) {
            const encoded = encodeURIComponent(String(val));
            resolvedUrl = resolvedUrl
              .replaceAll(`{${key}}`, encoded)
              .replace(
                new RegExp(`:${key.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&")}(?=/|$|\\?)`, "g"),
                encoded,
              );
          }
        }
        const mergedHeaders: Record<string, string> = { ...(resolvedReq.headers ?? {}) };
        if (resolvedReq.auth?.type && resolvedReq.auth.type !== "none") {
          if (resolvedReq.auth.type === "bearer" && resolvedReq.auth.token) {
            mergedHeaders.Authorization ??= `Bearer ${resolvedReq.auth.token}`;
          } else if (resolvedReq.auth.type === "basic" && resolvedReq.auth.username !== undefined) {
            const creds = Buffer.from(
              `${resolvedReq.auth.username}:${resolvedReq.auth.password ?? ""}`,
            ).toString("base64");
            mergedHeaders.Authorization ??= `Basic ${creds}`;
          } else if (resolvedReq.auth.type === "apikey" && resolvedReq.auth.value) {
            mergedHeaders[resolvedReq.auth.headerName?.trim() || "X-Api-Key"] ??=
              resolvedReq.auth.value;
          }
        }
        const started = Date.now();
        const apiCtx = await playwrightRequest.newContext({ baseURL });
        try {
          const resp = await apiCtx.fetch(resolvedUrl, {
            method: (body.method ?? "GET").toUpperCase(),
            headers: Object.keys(mergedHeaders).length > 0 ? mergedHeaders : undefined,
            params: resolvedReq.params,
            data: resolvedReq.body,
            form: resolvedReq.form,
            multipart: resolvedReq.multipart,
            timeout: body.timeoutMs ?? 15_000,
            maxRedirects: body.maxRedirects,
          });
          const rawText = await resp.text();
          const respHeaders = resp.headers();
          let parsedBody: unknown = rawText;
          if ((respHeaders["content-type"] ?? "").includes("application/json") && rawText.trim()) {
            try {
              parsedBody = JSON.parse(rawText);
            } catch {
              parsedBody = rawText;
            }
          }
          sendJson(res, 200, {
            status: resp.status(),
            statusText: resp.statusText(),
            durationMs: Date.now() - started,
            headers: respHeaders,
            body: parsedBody,
            rawText,
          });
        } catch (err) {
          sendJson(res, 400, {
            error: err instanceof Error ? err.message : String(err),
            durationMs: Date.now() - started,
          });
        } finally {
          await apiCtx.dispose();
        }
        return;
      }

      if (req.method === "POST" && pathname === "/api/run/cancel") {
        const body = await readJsonBody<{ runId?: string }>(req);
        if (body.runId && activeRuns.has(body.runId)) {
          activeRuns.get(body.runId)?.abort();
          sendJson(res, 200, { cancelled: true, runId: body.runId });
        } else {
          for (const ac of activeRuns.values()) ac.abort();
          sendJson(res, 200, { cancelled: activeRuns.size > 0 });
        }
        return;
      }

      if (req.method === "POST" && pathname === "/api/run/stream") {
        const body = await readJsonBody<{
          path: string;
          caseIndex?: number;
          stepRange?: { from?: number; to?: number };
          env?: string;
          workers?: number;
          tags?: string[];
          excludeTags?: string[];
          shard?: string;
          browserType?: "chromium" | "firefox" | "webkit";
          headed?: boolean;
          slowMo?: number;
          screenshotOnFailure?: boolean;
          screenshotEveryStep?: boolean;
          trace?: "off" | "on" | "retain-on-failure";
        }>(req);

        res.writeHead(200, {
          "content-type": "text/event-stream; charset=utf-8",
          "cache-control": "no-cache",
          connection: "keep-alive",
        });

        const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const ac = new AbortController();
        activeRuns.set(runId, ac);
        res.on("close", () => {
          if (!res.writableEnded) ac.abort();
        });

        const sendEvent = (eventName: string, data: unknown) => {
          if (res.writableEnded || res.destroyed) return;
          res.write(`event: ${eventName}\ndata: ${JSON.stringify(redactSecrets(data))}\n\n`);
        };
        sendEvent("run-meta", { runId });

        const onEvent = (evt: RunEvent) => sendEvent("run-event", evt);

        try {
          const safeTarget = resolveSafePath(runtime.workspaceRoot, body.path);
          const safeSlowMo =
            typeof body.slowMo === "number" && Number.isFinite(body.slowMo)
              ? Math.max(0, Math.min(10000, Math.round(body.slowMo)))
              : undefined;
          const validTraces = new Set(["off", "on", "retain-on-failure"]);
          const safeTrace =
            body.trace && validTraces.has(body.trace)
              ? (body.trace as "off" | "on" | "retain-on-failure")
              : "on";
          const validBrowsers = new Set(["chromium", "firefox", "webkit"]);
          const safeBrowser =
            body.browserType && validBrowsers.has(body.browserType)
              ? (body.browserType as "chromium" | "firefox" | "webkit")
              : "chromium";
          const runOpts = {
            env: body.env || undefined,
            browserType: safeBrowser,
            headed: Boolean(body.headed),
            ...(safeSlowMo ? { slowMo: safeSlowMo } : {}),
            screenshotOnFailure: body.screenshotOnFailure ?? true,
            screenshotEveryStep: Boolean(body.screenshotEveryStep),
            trace: safeTrace,
            origin: "studio" as const,
            signal: ac.signal,
            onEvent,
          };
          const stat = await fs.stat(safeTarget).catch(() => null);
          if (stat?.isDirectory()) {
            const folderRes = await runTestFolder(runtime, body.path, runOpts);
            await history.append(folderRes);
            sendEvent("complete", folderRes);
          } else if (safeTarget.endsWith(".json")) {
            const parsedShard =
              typeof body.shard === "string" && body.shard.trim()
                ? parseShardSpec(body.shard.trim())
                : undefined;
            const result = await runTestSuiteFile(runtime, safeTarget, {
              ...runOpts,
              workers: body.workers,
              ...(Array.isArray(body.tags) && body.tags.length > 0 ? { tags: body.tags } : {}),
              ...(Array.isArray(body.excludeTags) && body.excludeTags.length > 0
                ? { excludeTags: body.excludeTags }
                : {}),
              ...(parsedShard ? { shard: parsedShard } : {}),
            });
            await history.append(result);
            sendEvent("complete", result);
          } else {
            const results = await runTestAssetFile(runtime, safeTarget, {
              ...runOpts,
              origin: "studio",
              ...(body.caseIndex !== undefined ? { caseIndex: body.caseIndex } : {}),
              ...(body.stepRange ? { stepRange: body.stepRange } : {}),
            });
            if (results.length === 1 && results[0]) {
              await history.append(results[0]);
              sendEvent("complete", results[0]);
            } else {
              const passedCount = results.filter((r) => r.status === "passed").length;
              const failedCount = results.filter((r) => r.status === "failed").length;
              const syntheticSuite = {
                name: path.basename(safeTarget),
                filePath: safeTarget,
                workers: 1,
                status: (failedCount === 0 ? "passed" : "failed") as "passed" | "failed",
                durationMs: results.reduce((sum, r) => sum + r.durationMs, 0),
                passedCount,
                failedCount,
                results,
              };
              await history.append(syntheticSuite);
              sendEvent("complete", syntheticSuite);
            }
          }
        } catch (err) {
          sendEvent("run-error", {
            error: err instanceof Error ? err.message : String(err),
          });
        } finally {
          activeRuns.delete(runId);
          if (!res.writableEnded && !res.destroyed) {
            res.end();
          }
        }
        return;
      }

      sendJson(res, 404, { error: `Not found: ${pathname}` });
    } catch (err) {
      sendJson(res, 500, {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  });

  const listenPort = options.port ?? 4320;
  await new Promise<void>((resolve) => server.listen(listenPort, "127.0.0.1", resolve));
  actualPort = (server.address() as { port: number }).port;

  return {
    url: `http://127.0.0.1:${actualPort}`,
    port: actualPort,
    async close() {
      await recorder.stop();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}
