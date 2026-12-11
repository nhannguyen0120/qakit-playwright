import { execFile } from "node:child_process";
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
      requireHsts: z.boolean().default(false),
      forbidPoweredBy: z.boolean().default(true),
    }),
    async run(ctx, input) {
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const res = await ctx.api.request({ method: "GET", url: targetUrl, maxRedirects: 0 });
      const headers = Object.fromEntries(
        Object.entries(res.headers).map(([k, v]) => [k.toLowerCase(), v]),
      );

      const issues: string[] = [];
      if (!headers["content-security-policy"]) issues.push("Missing Content-Security-Policy");
      if ((headers["x-content-type-options"] ?? "").toLowerCase() !== "nosniff") {
        issues.push('Missing or invalid X-Content-Type-Options (expected "nosniff")');
      }
      const hasFrameGuard =
        Boolean(headers["x-frame-options"]) ||
        (headers["content-security-policy"] ?? "").toLowerCase().includes("frame-ancestors");
      if (!hasFrameGuard) {
        issues.push("Missing clickjacking guard (X-Frame-Options or CSP frame-ancestors)");
      }
      if (!headers["referrer-policy"]) issues.push("Missing Referrer-Policy");
      if (input.requireHsts && !headers["strict-transport-security"]) {
        issues.push("Missing Strict-Transport-Security");
      }
      if (input.forbidPoweredBy && headers["x-powered-by"]) {
        issues.push(`Server technology leaked via X-Powered-By: "${headers["x-powered-by"]}"`);
      }

      if (issues.length > 0) {
        throw new Error(`security.auditHeaders failed on ${targetUrl}: ${issues.join("; ")}`);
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
      "Audit Set-Cookie headers on an allowlisted path for HttpOnly, Secure, and SameSite flags.",
    inputSchema: z.object({
      path: z.string().min(1).default("/"),
      requireSecure: z.boolean().default(false),
    }),
    async run(ctx, input) {
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const res = await ctx.api.request({ method: "GET", url: targetUrl, maxRedirects: 0 });
      const rawSetCookie = res.headers["set-cookie"] ?? "";
      const cookies = rawSetCookie
        .split("\n")
        .map((c) => c.trim())
        .filter(Boolean);

      const issues: string[] = [];
      for (const raw of cookies) {
        const name = raw.split("=")[0]?.trim() || "cookie";
        const lower = raw.toLowerCase();
        if (!lower.includes("httponly")) issues.push(`Cookie "${name}" missing HttpOnly`);
        if (input.requireSecure && !lower.includes("secure")) {
          issues.push(`Cookie "${name}" missing Secure`);
        }
        if (!lower.includes("samesite=")) issues.push(`Cookie "${name}" missing SameSite`);
      }

      if (issues.length > 0) {
        throw new Error(`security.auditCookies failed on ${targetUrl}: ${issues.join("; ")}`);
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
    }),
    async run(ctx, input) {
      const targetUrl = assertAllowedTargetUrl(input.path, ctx.baseUrl);
      const res = await ctx.api.request({
        method: "GET",
        url: targetUrl,
        headers: { Origin: input.probeOrigin },
        maxRedirects: 0,
      });
      const acao = (res.headers["access-control-allow-origin"] ?? "").trim();
      const acac = (res.headers["access-control-allow-credentials"] ?? "").trim().toLowerCase();

      if (
        acac === "true" &&
        (acao === input.probeOrigin || acao === "*" || acao.toLowerCase() === "null")
      ) {
        throw new Error(
          `security.auditCors failed on ${targetUrl}: unsafe Access-Control-Allow-Origin "${acao}" with Access-Control-Allow-Credentials: true.`,
        );
      }
      return { url: targetUrl, allowOrigin: acao || null, allowCredentials: acac === "true" };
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

  return [auditHeaders, auditCookies, auditCors, nucleiScan];
}

export const securityActions: ActionDefinition[] = createSecurityActions();

export function securityPlugin(options: SecurityPluginOptions = {}): QakitPlugin {
  return {
    id: "@qakit/security",
    capability: "security",
    version: "0.2.0",
    actions: createSecurityActions(options),
  };
}
