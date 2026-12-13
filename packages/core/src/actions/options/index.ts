import { z } from "zod";
import { LocatorInputSchema } from "../../adapters/locator-builder.js";

export const TimeoutRetrySchema = z.object({
  timeoutMs: z.number().int().positive().optional().describe("Action timeout in milliseconds"),
  retry: z.number().int().min(0).max(5).optional().describe("Retry count on transient error"),
});

export const ClickOptionsSchema = z.object({
  button: z.enum(["left", "right", "middle"]).optional().describe("Mouse button"),
  modifiers: z
    .array(z.enum(["Alt", "Control", "Meta", "Shift", "ControlOrMeta"]))
    .optional()
    .describe("Keyboard modifiers held during click"),
  position: z
    .object({
      x: z.number(),
      y: z.number(),
    })
    .optional()
    .describe("Point relative to top-left corner of the element"),
  clickCount: z.number().int().min(1).max(3).optional().describe("Number of clicks"),
  delayMs: z.number().int().min(0).optional().describe("Delay between mousedown and mouseup (ms)"),
  force: z.boolean().optional().describe("Bypass Playwright actionability checks"),
  trial: z.boolean().optional().describe("Perform actionability checks without clicking"),
});

export const ScreenshotOptionsSchema = z.object({
  fullPage: z.boolean().optional().describe("Capture full scrollable page"),
  mask: z.array(LocatorInputSchema).optional().describe("Locators to mask in pink"),
  clip: z
    .object({
      x: z.number().nonnegative(),
      y: z.number().nonnegative(),
      width: z.number().positive(),
      height: z.number().positive(),
    })
    .optional()
    .describe("Clip region"),
  animations: z.enum(["allow", "disabled"]).optional().describe("CSS/Web animations handling"),
});

export const HttpAuthSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("none") }),
  z.object({ type: z.literal("bearer"), token: z.string().min(1) }),
  z.object({ type: z.literal("basic"), username: z.string(), password: z.string() }),
  z.object({
    type: z.literal("apikey"),
    header: z.string().min(1).default("x-api-key"),
    value: z.string().min(1),
  }),
]);

export const HttpRequestOptionsSchema = z.object({
  headers: z.record(z.string(), z.string()).optional().describe("HTTP request headers"),
  params: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .optional()
    .describe("Query string parameters"),
  pathParams: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
    .optional()
    .describe("URL path parameters replacing :key or {key}"),
  auth: HttpAuthSchema.optional().describe("Authentication helper"),
  timeoutMs: z.number().int().positive().optional().describe("Request timeout (ms)"),
  ignoreHTTPSErrors: z.boolean().optional().describe("Allow self-signed HTTPS certs"),
  failOnStatusCode: z.boolean().optional().describe("Fail immediately on >= 400 status"),
  maxRedirects: z.number().int().min(0).max(20).optional().describe("Maximum HTTP redirects"),
});

export const DbQueryOptionsSchema = z.object({
  params: z.array(z.unknown()).default([]).describe("Positional query bind parameters"),
  namedParams: z
    .record(z.string(), z.unknown())
    .optional()
    .describe("Named bind parameters (for drivers supporting named binds)"),
  timeoutMs: z.number().int().positive().optional().describe("Per-query timeout (ms)"),
  maxRows: z
    .number()
    .int()
    .positive()
    .optional()
    .describe("Maximum rows returned (capped by limits.db.maxRows)"),
});

export const SecuritySeveritySchema = z.enum(["info", "low", "medium", "high", "critical"]);

export const SecurityBaseSchema = z.object({
  headers: z.record(z.string(), z.string()).optional().describe("Custom request headers"),
  ignoreRuleIds: z
    .array(z.string().min(1))
    .optional()
    .describe("Rule IDs to suppress from findings"),
  failOnSeverity: SecuritySeveritySchema.optional().describe(
    "Minimum severity that fails the step",
  ),
  attachSarif: z.boolean().optional().describe("Attach findings as SARIF artifact"),
});

export const MobileTargetSchema = z.object({
  selector: LocatorInputSchema.optional().describe("Unified LocatorBuilder descriptor"),
  using: z
    .enum([
      "accessibility id",
      "id",
      "xpath",
      "class name",
      "-android uiautomator",
      "-ios predicate string",
      "-ios class chain",
      "-image",
    ])
    .optional()
    .describe("Legacy Appium W3C locator strategy"),
  value: z.string().min(1).optional().describe("Legacy Appium locator value"),
  sessionId: z.string().optional().describe("Explicit Appium session ID"),
  timeoutMs: z.number().int().positive().optional().describe("Element wait timeout (ms)"),
});

export const ArtifactOptionsSchema = z.object({
  attach: z.boolean().default(true).describe("Attach report/output files to run artifacts"),
  formats: z
    .array(z.enum(["json", "html", "sarif"]))
    .optional()
    .describe("Output formats"),
});
