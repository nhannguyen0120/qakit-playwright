import {
  type ActionContext,
  type ActionDefinition,
  assertAllowedTargetUrl,
  defineAction,
  type LocatorInput,
  LocatorInputSchema,
  QakitError,
  type QakitPlugin,
  resolveAppiumLocator,
} from "@qakit/core";
import { z } from "zod";

const W3C_ELEMENT_KEY = "element-6066-11e4-a52e-4f735466cecf";
const SESSION_VAR_KEY = "__qakit_mobile_session_id";

export type MobileLocatorStrategy =
  | "accessibility id"
  | "id"
  | "xpath"
  | "-android uiautomator"
  | "-ios predicate string"
  | "class name";

const MobileTargetFields = {
  selector: LocatorInputSchema.optional(),
  using: z
    .enum([
      "accessibility id",
      "id",
      "xpath",
      "-android uiautomator",
      "-ios predicate string",
      "class name",
    ])
    .optional(),
  value: z.string().min(1).optional(),
  sessionId: z.string().optional(),
};

function resolveMobileTarget(input: {
  selector?: LocatorInput;
  using?: MobileLocatorStrategy;
  value?: string;
}): { using: string; value: string } {
  if (input.selector !== undefined) {
    return resolveAppiumLocator(input.selector);
  }
  if (input.value) {
    return { using: input.using ?? "accessibility id", value: input.value };
  }
  throw new QakitError({
    code: "VALIDATION_ERROR",
    message: "Mobile action requires either `selector` (LocatorInput) or `value`.",
    actionId: "mobile",
    hint: 'Pass `selector: { by: "accessibilityId", value: "login-btn" }` or legacy `using`/`value`.',
  });
}

export interface MobilePluginOptions {
  /** Trusted Appium 2 server base URL (default: http://127.0.0.1:4723). */
  readonly serverUrl?: string;
  /** HTTP request timeout in milliseconds (default: 30000). */
  readonly timeoutMs?: number;
}

/**
 * Thin W3C WebDriver / Appium 2 HTTP client (zero native dependencies).
 * Enforces strict origin allowlisting, `redirect: "error"`, and `AbortSignal.timeout`.
 */
export class AppiumSessionClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;

  constructor(serverUrl = "http://127.0.0.1:4723", timeoutMs = 30_000) {
    this.baseUrl = assertAllowedTargetUrl(serverUrl, serverUrl).replace(/\/+$/, "");
    this.timeoutMs = timeoutMs;
  }

  private async call<T>(
    method: "GET" | "POST" | "DELETE",
    relPath: string,
    body?: unknown,
  ): Promise<T> {
    const url = assertAllowedTargetUrl(relPath, this.baseUrl);
    const res = await fetch(url, {
      method,
      headers: body !== undefined ? { "content-type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    const parsed = (await res.json()) as {
      value?: T & { error?: string; message?: string };
    };
    if (!res.ok) {
      const msg = parsed?.value?.message ?? `Appium W3C HTTP ${res.status}`;
      throw new QakitError({
        code: "UI_ACTION_ERROR",
        message: msg,
        actionId: "mobile",
        hint: `Verify Appium 2 server is running at ${this.baseUrl}.`,
      });
    }
    return parsed.value as T;
  }

  async createSession(capabilities: Record<string, unknown>): Promise<string> {
    const val = await this.call<{ sessionId?: string }>("POST", "/session", {
      capabilities: { alwaysMatch: capabilities },
    });
    const sid = val?.sessionId;
    if (!sid) {
      throw new Error("Appium 2 server did not return a sessionId.");
    }
    return sid;
  }

  async findElement(
    sessionId: string,
    using: MobileLocatorStrategy,
    value: string,
  ): Promise<string> {
    const sid = encodeURIComponent(sessionId);
    const val = await this.call<Record<string, string>>("POST", `/session/${sid}/element`, {
      using,
      value,
    });
    const elementId = val?.[W3C_ELEMENT_KEY] ?? val?.ELEMENT;
    if (!elementId) {
      throw new Error(`Mobile element not found (${using}="${value}").`);
    }
    return elementId;
  }

  async click(sessionId: string, elementId: string): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    const eid = encodeURIComponent(elementId);
    await this.call("POST", `/session/${sid}/element/${eid}/click`, {});
  }

  async sendKeys(sessionId: string, elementId: string, text: string): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    const eid = encodeURIComponent(elementId);
    await this.call("POST", `/session/${sid}/element/${eid}/value`, {
      text,
      value: Array.from(text),
    });
  }

  async getText(sessionId: string, elementId: string): Promise<string> {
    const sid = encodeURIComponent(sessionId);
    const eid = encodeURIComponent(elementId);
    return this.call<string>("GET", `/session/${sid}/element/${eid}/text`);
  }

  async isDisplayed(sessionId: string, elementId: string): Promise<boolean> {
    const sid = encodeURIComponent(sessionId);
    const eid = encodeURIComponent(elementId);
    return Boolean(await this.call<boolean>("GET", `/session/${sid}/element/${eid}/displayed`));
  }

  async screenshot(sessionId: string): Promise<string> {
    const sid = encodeURIComponent(sessionId);
    return this.call<string>("GET", `/session/${sid}/screenshot`);
  }

  async deleteSession(sessionId: string): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("DELETE", `/session/${sid}`);
  }
}

function requireSessionId(ctx: ActionContext, explicit?: string): string {
  const sid = explicit ?? (ctx.vars[SESSION_VAR_KEY] as string | undefined);
  if (!sid) {
    throw new QakitError({
      code: "UI_ACTION_ERROR",
      message: "No active mobile session.",
      actionId: "mobile",
      hint: "Call `mobile.startSession` before interacting with mobile elements.",
    });
  }
  return sid;
}

/**
 * Creates opt-in Native Mobile App testing actions backed by Appium 2 (W3C WebDriver).
 */
export function createMobileActions(options: MobilePluginOptions = {}): ActionDefinition[] {
  const client = new AppiumSessionClient(options.serverUrl, options.timeoutMs);

  const startSession = defineAction({
    id: "mobile.startSession",
    scope: "global",
    capability: "mobile",
    label: "Start Mobile Session (Appium 2)",
    riskLevel: "active",
    presets: {
      "Android Emulator": {
        platformName: "Android",
        automationName: "UiAutomator2",
        deviceName: "Pixel_8_API_34",
      },
      "iOS Simulator": { platformName: "iOS", automationName: "XCUITest", deviceName: "iPhone 15" },
    },
    description: "Start an Appium 2 W3C WebDriver session for Android or iOS.",
    inputSchema: z.object({
      platformName: z.enum(["Android", "iOS"]),
      automationName: z.enum(["UiAutomator2", "XCUITest"]).optional(),
      deviceName: z.string().min(1),
      app: z.string().min(1).optional(),
      appPackage: z.string().min(1).optional(),
      appActivity: z.string().min(1).optional(),
      bundleId: z.string().min(1).optional(),
    }),
    async run(ctx, input) {
      const caps: Record<string, unknown> = {
        platformName: input.platformName,
        "appium:automationName":
          input.automationName ?? (input.platformName === "Android" ? "UiAutomator2" : "XCUITest"),
        "appium:deviceName": input.deviceName,
      };
      if (input.app) caps["appium:app"] = input.app;
      if (input.appPackage) caps["appium:appPackage"] = input.appPackage;
      if (input.appActivity) caps["appium:appActivity"] = input.appActivity;
      if (input.bundleId) caps["appium:bundleId"] = input.bundleId;

      const sessionId = await client.createSession(caps);
      ctx.vars[SESSION_VAR_KEY] = sessionId;
      return { sessionId, platformName: input.platformName, deviceName: input.deviceName };
    },
  });

  const tap = defineAction({
    id: "mobile.tap",
    scope: "global",
    capability: "mobile",
    label: "Tap Mobile Element",
    riskLevel: "safe",
    description:
      "Find and tap a native mobile element via Appium 2 (supports unified LocatorBuilder `selector` or legacy `using`/`value`).",
    inputSchema: z
      .object(MobileTargetFields)
      .refine((d) => Boolean(d.selector) || Boolean(d.value), {
        message: "Provide either `selector` or `value`.",
      }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      const target = resolveMobileTarget(input);
      const eid = await client.findElement(
        sid,
        target.using as MobileLocatorStrategy,
        target.value,
      );
      await client.click(sid, eid);
      return { tapped: target.value };
    },
  });

  const fill = defineAction({
    id: "mobile.fill",
    scope: "global",
    capability: "mobile",
    label: "Fill Mobile Input",
    riskLevel: "safe",
    description:
      "Type text into a native mobile input element via Appium 2 (supports unified LocatorBuilder `selector`).",
    inputSchema: z
      .object({
        ...MobileTargetFields,
        text: z.string(),
      })
      .refine((d) => Boolean(d.selector) || Boolean(d.value), {
        message: "Provide either `selector` or `value`.",
      }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      const target = resolveMobileTarget(input);
      const eid = await client.findElement(
        sid,
        target.using as MobileLocatorStrategy,
        target.value,
      );
      await client.sendKeys(sid, eid, input.text);
      return { filled: target.value };
    },
  });

  const assertText = defineAction({
    id: "mobile.assertText",
    scope: "global",
    capability: "mobile",
    label: "Assert Mobile Text",
    riskLevel: "safe",
    description: "Assert a native mobile element contains (or equals) expected text.",
    inputSchema: z
      .object({
        ...MobileTargetFields,
        expected: z.string(),
        exact: z.boolean().default(false),
      })
      .refine((d) => Boolean(d.selector) || Boolean(d.value), {
        message: "Provide either `selector` or `value`.",
      }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      const target = resolveMobileTarget(input);
      const eid = await client.findElement(
        sid,
        target.using as MobileLocatorStrategy,
        target.value,
      );
      const actual = await client.getText(sid, eid);
      const ok = input.exact ? actual === input.expected : actual.includes(input.expected);
      if (!ok) {
        throw new Error(
          `mobile.assertText failed for "${target.value}": expected "${input.expected}", got "${actual}".`,
        );
      }
      return { actual };
    },
  });

  const assertVisible = defineAction({
    id: "mobile.assertVisible",
    scope: "global",
    capability: "mobile",
    label: "Assert Mobile Element Visible",
    riskLevel: "safe",
    description: "Assert a native mobile element is displayed on screen.",
    inputSchema: z
      .object(MobileTargetFields)
      .refine((d) => Boolean(d.selector) || Boolean(d.value), {
        message: "Provide either `selector` or `value`.",
      }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      const target = resolveMobileTarget(input);
      const eid = await client.findElement(
        sid,
        target.using as MobileLocatorStrategy,
        target.value,
      );
      const displayed = await client.isDisplayed(sid, eid);
      if (!displayed) {
        throw new Error(`mobile.assertVisible failed: element "${target.value}" is not displayed.`);
      }
      return { visible: true };
    },
  });

  const screenshot = defineAction({
    id: "mobile.screenshot",
    scope: "global",
    capability: "mobile",
    label: "Capture Mobile Screenshot",
    riskLevel: "safe",
    description: "Capture a base64 PNG screenshot from the active Appium 2 session.",
    inputSchema: z.object({ sessionId: z.string().optional() }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      const base64Png = await client.screenshot(sid);
      return { bytes: Buffer.from(base64Png, "base64").length };
    },
  });

  const closeSession = defineAction({
    id: "mobile.closeSession",
    scope: "global",
    capability: "mobile",
    label: "Close Mobile Session",
    riskLevel: "safe",
    description: "Close the active Appium 2 session (recommended inside afterSteps).",
    inputSchema: z.object({ sessionId: z.string().optional() }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      try {
        await client.deleteSession(sid);
      } finally {
        if (ctx.vars[SESSION_VAR_KEY] === sid) {
          delete ctx.vars[SESSION_VAR_KEY];
        }
      }
      return { closed: sid };
    },
  });

  return [startSession, tap, fill, assertText, assertVisible, screenshot, closeSession];
}

export const mobileActions: ActionDefinition[] = createMobileActions();

export function mobilePlugin(options: MobilePluginOptions = {}): QakitPlugin {
  return {
    id: "@qakit/mobile",
    capability: "mobile",
    version: "0.2.0",
    actions: createMobileActions(options),
  };
}
