import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  type ActionDefinition,
  assertAllowedTargetUrl,
  defineAction,
  QakitError,
  type QakitPlugin,
  type SecurityFinding,
} from "@qakit-pw/core";
import { z } from "zod";

const execFileAsync = promisify(execFile);

export type NucleiSeverity = "info" | "low" | "medium" | "high" | "critical";

const SEVERITY_RANK: Readonly<Record<NucleiSeverity, number>> = {
  info: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

const FORBIDDEN_NUCLEI_TAGS = new Set([
  "dos",
  "fuzz",
  "intrusive",
  "exploit",
  "brute-force",
  "rce",
  "sqli",
  "takeover",
]);

const SAFE_TAG_REGEX = /^[a-z0-9][a-z0-9-]*$/;

export interface NucleiFinding {
  templateId: string;
  name: string;
  severity: NucleiSeverity;
  matchedAt?: string;
}

export interface SecurityPluginOptions {
  /** Injectable Nuclei runner for deterministic testing without requiring nuclei binary. */
  readonly runNuclei?: (args: {
    url: string;
    severities: NucleiSeverity[];
    tags?: string[];
  }) => Promise<NucleiFinding[]>;
}

async function defaultRunNuclei(args: {
  url: string;
  severities: NucleiSeverity[];
  tags?: string[];
}): Promise<NucleiFinding[]> {
  const cliArgs = [
    "-u",
    args.url,
    "-jsonl",
    "-silent",
    "-severity",
    args.severities.join(","),
    "-etags",
    Array.from(FORBIDDEN_NUCLEI_TAGS).join(","),
  ];
  if (args.tags && args.tags.length > 0) {
    cliArgs.push("-tags", args.tags.join(","));
  }

  try {
    const { stdout } = await execFileAsync("nuclei", cliArgs, {
      shell: false,
      timeout: 120_000,
      maxBuffer: 10 * 1024 * 1024,
      windowsHide: true,
    });
    const findings: NucleiFinding[] = [];
    for (const line of stdout.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      try {
        const parsed = JSON.parse(trimmed) as {
          "template-id"?: string;
          "matched-at"?: string;
          info?: { name?: string; severity?: string };
        };
        const rawSev = (parsed.info?.severity ?? "info").toLowerCase();
        const severity: NucleiSeverity =
          rawSev in SEVERITY_RANK ? (rawSev as NucleiSeverity) : "info";
        findings.push({
          templateId: parsed["template-id"] ?? "unknown",
          name: parsed.info?.name ?? parsed["template-id"] ?? "Finding",
          severity,
          matchedAt: parsed["matched-at"],
        });
      } catch {
        // Ignore non-JSON banner lines
      }
    }
    return findings;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === "ENOENT" || code === "EINVAL") {
      throw new QakitError({
        code: "CONFIG_ERROR",
        message: "Nuclei binary not found on PATH.",
        actionId: "security.nucleiScan",
        hint: "Install ProjectDiscovery Nuclei (https://docs.projectdiscovery.io/tools/nuclei/install) and ensure `nuclei` is on PATH.",
        cause: err,
      });
    }
    throw err;
  }
}

/**
 * Creates opt-in Security Testing actions:
 * - `security.auditHeaders`
 * - `security.auditCookies`
 * - `security.auditCors`
 * - `security.nucleiScan`
 */
export function createSecurityActions(options: SecurityPluginOptions = {}): ActionDefinition[] {
  const runNuclei = options.runNuclei ?? defaultRunNuclei;

  const auditHeaders = defineAction({
    id: "security.auditHeaders",
    scope: "global",
    capability: "security",
    label: "Audit Security Headers",
    riskLevel: "safe",
    presets: {
      "Standard Web Headers": { path: "/", requireHsts: false, forbidPoweredBy: true },
      "Strict HTTPS + HSTS": { path: "/", requireHsts: true, forbidPoweredBy: true },
    },
    description:
      "Audit HTTP security response headers (CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy, optional HSTS) via Playwright APIRequestContext.",
    inputSchema: z.object({
      path: z.string().min(1).default("/"),
      headers: z.record(z.string(), z.string()).optional(),
      requireHsts: z.boolean().default(false),
      forbidPoweredBy: z.boolean().default(true),
      checkCspStrength: z.boolean().default(true),
    }),
    async run(ctx, input) {
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const res = await ctx.api.request({
        method: "GET",
        url: targetUrl,
        headers: input.headers,
        maxRedirects: 0,
      });
      const headers = Object.fromEntries(
        Object.entries(res.headers).map(([k, v]) => [k.toLowerCase(), v]),
      );

      const findings: SecurityFinding[] = [];
      const csp = headers["content-security-policy"] ?? "";
      if (!csp) {
        findings.push({
          ruleId: "SEC-HDR-CSP",
          severity: "medium",
          title: "Missing Content-Security-Policy",
          target: targetUrl,
        });
      } else if (
        input.checkCspStrength &&
        (/unsafe-inline|unsafe-eval/i.test(csp) || /script-src[^;]*\*/i.test(csp))
      ) {
        findings.push({
          ruleId: "SEC-HDR-CSP-WEAK",
          severity: "low",
          title: "Weak CSP directive (unsafe-inline/unsafe-eval/*)",
          target: targetUrl,
        });
      }
      if ((headers["x-content-type-options"] ?? "").toLowerCase() !== "nosniff") {
        findings.push({
          ruleId: "SEC-HDR-NOSNIFF",
          severity: "low",
          title: 'Missing or invalid X-Content-Type-Options (expected "nosniff")',
          target: targetUrl,
        });
      }
      const hasFrameGuard =
        Boolean(headers["x-frame-options"]) || csp.toLowerCase().includes("frame-ancestors");
      if (!hasFrameGuard) {
        findings.push({
          ruleId: "SEC-HDR-FRAME",
          severity: "medium",
          title: "Missing clickjacking guard (X-Frame-Options or CSP frame-ancestors)",
          target: targetUrl,
        });
      }
      if (!headers["referrer-policy"]) {
        findings.push({
          ruleId: "SEC-HDR-REFERRER",
          severity: "low",
          title: "Missing Referrer-Policy",
          target: targetUrl,
        });
      }
      if (input.requireHsts && !headers["strict-transport-security"]) {
        findings.push({
          ruleId: "SEC-HDR-HSTS",
          severity: "high",
          title: "Missing Strict-Transport-Security",
          target: targetUrl,
        });
      }
      if (input.forbidPoweredBy && headers["x-powered-by"]) {
        findings.push({
          ruleId: "SEC-HDR-POWEREDBY",
          severity: "info",
          title: `Server technology leaked via X-Powered-By: "${headers["x-powered-by"]}"`,
          target: targetUrl,
        });
      }

      ctx.setStepReport?.({
        kind: "security",
        summary: `Headers audit: ${findings.length} finding(s) on ${targetUrl}`,
        metrics: {
          findings: findings.length,
          high: findings.filter((f) => f.severity === "high").length,
          medium: findings.filter((f) => f.severity === "medium").length,
          low: findings.filter((f) => f.severity === "low").length,
        },
        findings,
      });

      if (findings.length > 0) {
        throw new Error(
          `security.auditHeaders failed on ${targetUrl}: ${findings.map((f) => f.title).join("; ")}`,
        );
      }
      return { url: targetUrl, status: res.status, passed: true, checkedHeaders: 5 };
    },
  });

  const auditCookies = defineAction({
    id: "security.auditCookies",
    scope: "global",
    capability: "security",
    label: "Audit Cookie Flags",
    riskLevel: "safe",
    presets: {
      "HttpOnly + SameSite": { path: "/", requireSecure: false },
      "Strict Production Cookies": { path: "/", requireSecure: true },
    },
    description:
      "Audit Set-Cookie headers on an allowlisted path (GET or POST login) for HttpOnly, Secure, and SameSite flags.",
    inputSchema: z.object({
      path: z.string().min(1).default("/"),
      method: z.enum(["GET", "POST"]).default("GET"),
      headers: z.record(z.string(), z.string()).optional(),
      body: z.unknown().optional(),
      requireSecure: z.boolean().default(false),
    }),
    async run(ctx, input) {
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const res = await ctx.api.request({
        method: input.method,
        url: targetUrl,
        headers: input.headers,
        body: input.body,
        maxRedirects: 0,
      });
      const rawSetCookie = res.headers["set-cookie"] ?? "";
      const cookies = rawSetCookie
        .split("\n")
        .map((c) => c.trim())
        .filter(Boolean);

      const findings: SecurityFinding[] = [];
      for (const raw of cookies) {
        const name = raw.split("=")[0]?.trim() || "cookie";
        const lower = raw.toLowerCase();
        if (!lower.includes("httponly")) {
          findings.push({
            ruleId: "SEC-COOKIE-HTTPONLY",
            severity: "medium",
            title: `Cookie "${name}" missing HttpOnly`,
            target: targetUrl,
          });
        }
        if ((input.requireSecure || lower.includes("samesite=none")) && !lower.includes("secure")) {
          findings.push({
            ruleId: "SEC-COOKIE-SECURE",
            severity: "high",
            title: `Cookie "${name}" missing Secure`,
            target: targetUrl,
          });
        }
        if (!lower.includes("samesite=")) {
          findings.push({
            ruleId: "SEC-COOKIE-SAMESITE",
            severity: "medium",
            title: `Cookie "${name}" missing SameSite`,
            target: targetUrl,
          });
        }
      }

      ctx.setStepReport?.({
        kind: "security",
        summary: `Cookie audit: ${cookies.length} cookie(s), ${findings.length} finding(s)`,
        metrics: { cookiesChecked: cookies.length, findings: findings.length },
        findings,
      });

      if (findings.length > 0) {
        throw new Error(
          `security.auditCookies failed on ${targetUrl}: ${findings.map((f) => f.title).join("; ")}`,
        );
      }
      return { url: targetUrl, cookiesChecked: cookies.length, passed: true };
    },
  });

  const auditCors = defineAction({
    id: "security.auditCors",
    scope: "global",
    capability: "security",
    label: "Audit CORS Policy",
    riskLevel: "safe",
    presets: {
      "Probe Untrusted Origin": { path: "/", probeOrigin: "https://evil.example" },
    },
    description:
      "Probe CORS headers with an untrusted Origin and fail on unsafe credential reflection or wildcard credentials.",
    inputSchema: z.object({
      path: z.string().min(1).default("/"),
      probeOrigin: z.string().url().default("https://evil.example"),
      headers: z.record(z.string(), z.string()).optional(),
    }),
    async run(ctx, input) {
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const res = await ctx.api.request({
        method: "GET",
        url: targetUrl,
        headers: { ...(input.headers ?? {}), Origin: input.probeOrigin },
        maxRedirects: 0,
      });
      const acao = (res.headers["access-control-allow-origin"] ?? "").trim();
      const acac = (res.headers["access-control-allow-credentials"] ?? "").trim().toLowerCase();

      const findings: SecurityFinding[] = [];
      if (
        acac === "true" &&
        (acao === input.probeOrigin || acao === "*" || acao.toLowerCase() === "null")
      ) {
        findings.push({
          ruleId: "SEC-CORS-CREDS",
          severity: "high",
          title: `Unsafe Access-Control-Allow-Origin "${acao}" with Access-Control-Allow-Credentials: true`,
          target: targetUrl,
        });
      }
      ctx.setStepReport?.({
        kind: "security",
        summary: `CORS audit: ${findings.length} finding(s) on ${targetUrl}`,
        metrics: { findings: findings.length, allowCredentials: acac === "true" },
        findings,
      });
      if (findings.length > 0) {
        throw new Error(`security.auditCors failed on ${targetUrl}: ${findings[0]!.title}.`);
      }
      return { url: targetUrl, allowOrigin: acao || null, allowCredentials: acac === "true" };
    },
  });

  const auditAuth = defineAction({
    id: "security.auditAuth",
    scope: "global",
    capability: "security",
    label: "Audit Endpoint Auth & Methods",
    riskLevel: "safe",
    presets: {
      "Require 401/403 Unauthenticated": {
        path: "/api/orders",
        expectedRejectedStatuses: [401, 403],
      },
    },
    description: "Verify that protected endpoints reject unauthenticated requests (401/403).",
    inputSchema: z.object({
      path: z.string().min(1),
      method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).default("GET"),
      expectedRejectedStatuses: z.array(z.number().int()).default([401, 403]),
    }),
    async run(ctx, input) {
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const res = await ctx.api.request({
        method: input.method,
        url: targetUrl,
        maxRedirects: 0,
      });
      const rejected = input.expectedRejectedStatuses.includes(res.status);
      const findings: SecurityFinding[] = rejected
        ? []
        : [
            {
              ruleId: "SEC-AUTH-BYPASS",
              severity: "critical",
              title: `Unauthenticated ${input.method} returned HTTP ${res.status} (expected ${input.expectedRejectedStatuses.join("/")})`,
              target: targetUrl,
            },
          ];
      ctx.setStepReport?.({
        kind: "security",
        summary: rejected
          ? `AuthZ gate verified (HTTP ${res.status})`
          : `AuthZ bypass risk: HTTP ${res.status}`,
        metrics: { status: res.status, findings: findings.length },
        findings,
      });
      if (!rejected) {
        throw new Error(`security.auditAuth failed on ${targetUrl}: ${findings[0]!.title}`);
      }
      return { url: targetUrl, status: res.status, protected: true };
    },
  });

  const scanExposure = defineAction({
    id: "security.scanExposure",
    scope: "global",
    capability: "security",
    label: "Scan Response Exposure & Leaks",
    riskLevel: "safe",
    presets: {
      "Check Stack Traces & Secrets": { path: "/" },
    },
    description:
      "Scan an allowlisted endpoint response body for leaked stack traces, SQL errors, or secret/token patterns.",
    inputSchema: z.object({
      path: z.string().min(1).default("/"),
      headers: z.record(z.string(), z.string()).optional(),
    }),
    async run(ctx, input) {
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const res = await ctx.api.request({
        method: "GET",
        url: targetUrl,
        headers: input.headers,
        maxRedirects: 0,
      });
      const body = res.rawText ?? "";
      const patterns: Array<{
        ruleId: string;
        severity: SecurityFinding["severity"];
        title: string;
        re: RegExp;
      }> = [
        {
          ruleId: "SEC-EXP-STACK",
          severity: "medium",
          title: "Stack trace / file path leaked in response",
          re: /\bat\s+[A-Za-z0-9_.$]+\s+\([^)]+:\d+:\d+\)/,
        },
        {
          ruleId: "SEC-EXP-SQL",
          severity: "high",
          title: "SQL / database error message leaked",
          re: /(SQLITE_ERROR|PG::|ORA-\d{5}|You have an error in your SQL syntax|Microsoft OLE DB Provider)/i,
        },
        {
          ruleId: "SEC-EXP-SECRET",
          severity: "critical",
          title: "Private key or API token pattern exposed",
          re: /(-----BEGIN [A-Z ]*PRIVATE KEY-----|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,})/,
        },
      ];
      const findings: SecurityFinding[] = [];
      for (const p of patterns) {
        if (p.re.test(body)) {
          findings.push({
            ruleId: p.ruleId,
            severity: p.severity,
            title: p.title,
            target: targetUrl,
          });
        }
      }
      ctx.setStepReport?.({
        kind: "security",
        summary: `Exposure scan: ${findings.length} finding(s) on ${targetUrl}`,
        metrics: { findings: findings.length, status: res.status },
        findings,
      });
      if (findings.length > 0) {
        throw new Error(
          `security.scanExposure failed on ${targetUrl}: ${findings.map((f) => f.title).join("; ")}`,
        );
      }
      return { url: targetUrl, status: res.status, clean: true };
    },
  });

  const nucleiScan = defineAction({
    id: "security.nucleiScan",
    scope: "global",
    capability: "security",
    label: "Nuclei DAST Scan",
    riskLevel: "active",
    presets: {
      "Safe Misconfig Scan": {
        path: "/",
        severities: ["medium", "high", "critical"],
        tags: ["misconfig"],
        failOnSeverity: "high",
      },
    },
    description:
      "Run ProjectDiscovery Nuclei DAST scan against an allowlisted app origin, blocking intrusive/DoS tags.",
    inputSchema: z.object({
      path: z.string().min(1).default("/"),
      severities: z
        .array(z.enum(["info", "low", "medium", "high", "critical"]))
        .min(1)
        .default(["medium", "high", "critical"]),
      tags: z.array(z.string().min(1)).optional(),
      failOnSeverity: z.enum(["info", "low", "medium", "high", "critical"]).default("high"),
    }),
    async run(ctx, input) {
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const validatedTags: string[] = [];
      for (const rawTag of input.tags ?? []) {
        const tag = rawTag.trim();
        if (!SAFE_TAG_REGEX.test(tag)) {
          throw new Error(
            `security.nucleiScan invalid tag "${rawTag}": tags must be lowercase alphanumeric/hyphen and cannot start with "-".`,
          );
        }
        if (FORBIDDEN_NUCLEI_TAGS.has(tag)) {
          throw new Error(
            `security.nucleiScan safety guard: destructive/intrusive tag "${tag}" is blocked.`,
          );
        }
        validatedTags.push(tag);
      }

      const findings = await runNuclei({
        url: targetUrl,
        severities: input.severities,
        tags: validatedTags.length > 0 ? validatedTags : undefined,
      });

      const mappedFindings: SecurityFinding[] = findings.map((f) => ({
        ruleId: f.templateId,
        severity: f.severity,
        title: f.name,
        target: f.matchedAt ?? targetUrl,
      }));
      ctx.setStepReport?.({
        kind: "security",
        summary: `Nuclei scan: ${mappedFindings.length} finding(s) on ${targetUrl}`,
        metrics: {
          findings: mappedFindings.length,
          critical: mappedFindings.filter((f) => f.severity === "critical").length,
          high: mappedFindings.filter((f) => f.severity === "high").length,
          medium: mappedFindings.filter((f) => f.severity === "medium").length,
          low: mappedFindings.filter((f) => f.severity === "low").length,
        },
        findings: mappedFindings,
      });

      const thresholdRank = SEVERITY_RANK[input.failOnSeverity];
      const blocking = findings.filter((f) => SEVERITY_RANK[f.severity] >= thresholdRank);
      if (blocking.length > 0) {
        const summary = blocking
          .map((f) => `[${f.severity.toUpperCase()}] ${f.templateId}`)
          .join(", ");
        throw new Error(
          `security.nucleiScan found ${blocking.length} blocking finding(s): ${summary}`,
        );
      }
      return { url: targetUrl, totalFindings: findings.length, findings };
    },
  });

  return [auditHeaders, auditCookies, auditCors, auditAuth, scanExposure, nucleiScan];
}

export const securityActions: ActionDefinition[] = createSecurityActions();

export function securityPlugin(options: SecurityPluginOptions = {}): QakitPlugin {
  return {
    id: "@qakit-pw/security",
    capability: "security",
    version: "0.2.0",
    actions: createSecurityActions(options),
  };
}
