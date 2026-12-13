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
} from "@qakit-pw/core";
import { z } from "zod";

const W3C_ELEMENT_KEY = "element-6066-11e4-a52e-4f735466cecf";
const SESSION_VAR_KEY = "__qakit_mobile_session_id";

export type MobileLocatorStrategy =
  | "accessibility id"
  | "id"
  | "xpath"
  | "css selector"
  | "-android uiautomator"
  | "-ios predicate string"
  | "-ios class chain"
  | "-image"
  | "class name";

const MobileTargetFields = {
  selector: LocatorInputSchema.optional(),
  using: z
    .enum([
      "accessibility id",
      "id",
      "xpath",
      "css selector",
      "-android uiautomator",
      "-ios predicate string",
      "-ios class chain",
      "-image",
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
  /** Optional HTTP headers (e.g. cloud hub API tokens). */
  readonly headers?: Readonly<Record<string, string>>;
  /** Optional Basic Auth credentials for BrowserStack / SauceLabs Appium hubs. */
  readonly basicAuth?: { readonly username: string; readonly password: string };
}

/**
 * Thin W3C WebDriver / Appium 2 HTTP client (zero native dependencies).
 * Enforces strict origin allowlisting, `redirect: "error"`, and `AbortSignal.timeout`.
 */
export class AppiumSessionClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly authHeaders: Record<string, string>;

  constructor(
    serverUrl = "http://127.0.0.1:4723",
    timeoutMs = 30_000,
    opts?: {
      headers?: Readonly<Record<string, string>>;
      basicAuth?: { username: string; password: string };
    },
  ) {
    this.baseUrl = assertAllowedTargetUrl(serverUrl, serverUrl).replace(/\/+$/, "");
    this.timeoutMs = timeoutMs;
    this.authHeaders = { ...(opts?.headers ?? {}) };
    if (opts?.basicAuth) {
      const creds = Buffer.from(`${opts.basicAuth.username}:${opts.basicAuth.password}`).toString(
        "base64",
      );
      this.authHeaders.Authorization ??= `Basic ${creds}`;
    }
  }

  private async call<T>(
    method: "GET" | "POST" | "DELETE",
    relPath: string,
    body?: unknown,
  ): Promise<T> {
    const url = assertAllowedTargetUrl(relPath, this.baseUrl);
    const headers: Record<string, string> = { ...this.authHeaders };
    if (body !== undefined) headers["content-type"] = "application/json";
    const res = await fetch(url, {
      method,
      headers: Object.keys(headers).length > 0 ? headers : undefined,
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
    try {
      return Boolean(await this.call<boolean>("GET", `/session/${sid}/element/${eid}/displayed`));
    } catch {
      const rect = await this.call<{ width?: number; height?: number }>(
        "GET",
        `/session/${sid}/element/${eid}/rect`,
      ).catch(() => null);
      return Boolean(rect && (rect.width ?? 0) > 0 && (rect.height ?? 0) > 0);
    }
  }

  async getPageSource(sessionId: string): Promise<string> {
    const sid = encodeURIComponent(sessionId);
    return this.call<string>("GET", `/session/${sid}/source`);
  }

  async tapAt(sessionId: string, x: number, y: number): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/actions`, {
      actions: [
        {
          type: "pointer",
          id: "finger1",
          parameters: { pointerType: "touch" },
          actions: [
            { type: "pointerMove", duration: 0, x: Math.round(x), y: Math.round(y) },
            { type: "pointerDown", button: 0 },
            { type: "pause", duration: 50 },
            { type: "pointerUp", button: 0 },
          ],
        },
      ],
    });
  }

  async pressKeyCode(sessionId: string, keycode: number): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/appium/device/press_keycode`, { keycode });
  }

  async acceptAlert(sessionId: string): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/alert/accept`, {});
  }

  async dismissAlert(sessionId: string): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/alert/dismiss`, {});
  }

  async findElements(sessionId: string, using: string, value: string): Promise<string[]> {
    const sid = encodeURIComponent(sessionId);
    const list = await this.call<Array<Record<string, string>>>(
      "POST",
      `/session/${sid}/elements`,
      {
        using,
        value,
      },
    );
    return Array.isArray(list) ? list.map((el) => el[W3C_ELEMENT_KEY] ?? "").filter(Boolean) : [];
  }

  async isElementEnabled(sessionId: string, elementId: string): Promise<boolean> {
    const sid = encodeURIComponent(sessionId);
    const eid = encodeURIComponent(elementId);
    return Boolean(await this.call<boolean>("GET", `/session/${sid}/element/${eid}/enabled`));
  }

  async isElementSelected(sessionId: string, elementId: string): Promise<boolean> {
    const sid = encodeURIComponent(sessionId);
    const eid = encodeURIComponent(elementId);
    return Boolean(await this.call<boolean>("GET", `/session/${sid}/element/${eid}/selected`));
  }

  async installApp(sessionId: string, appPath: string): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/appium/device/install_app`, { appPath });
  }

  async removeApp(sessionId: string, appId: string): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/appium/device/remove_app`, { appId });
  }

  async backgroundApp(sessionId: string, seconds: number): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/appium/app/background`, { seconds });
  }

  async executeScript<T = unknown>(
    sessionId: string,
    script: string,
    args: unknown[] = [],
  ): Promise<T> {
    const sid = encodeURIComponent(sessionId);
    return this.call<T>("POST", `/session/${sid}/execute/sync`, { script, args });
  }

  async findElementWithWait(
    sessionId: string,
    using: MobileLocatorStrategy,
    value: string,
    timeoutMs = 5000,
  ): Promise<string> {
    const deadline = Date.now() + Math.max(0, timeoutMs);
    let lastErr: unknown;
    while (true) {
      try {
        return await this.findElement(sessionId, using, value);
      } catch (err) {
        lastErr = err;
        if (Date.now() >= deadline) break;
        await new Promise((r) => setTimeout(r, 250));
      }
    }
    throw lastErr instanceof Error
      ? lastErr
      : new Error(`Mobile element not found within ${timeoutMs}ms (${using}="${value}").`);
  }

  async waitForHidden(
    sessionId: string,
    using: MobileLocatorStrategy,
    value: string,
    timeoutMs = 5000,
  ): Promise<void> {
    const deadline = Date.now() + Math.max(0, timeoutMs);
    while (true) {
      try {
        const eid = await this.findElement(sessionId, using, value);
        const visible = await this.isDisplayed(sessionId, eid);
        if (!visible) return;
      } catch {
        return;
      }
      if (Date.now() >= deadline) {
        throw new Error(
          `Mobile element remained visible after ${timeoutMs}ms (${using}="${value}").`,
        );
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  async clearElement(sessionId: string, elementId: string): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    const eid = encodeURIComponent(elementId);
    await this.call("POST", `/session/${sid}/element/${eid}/clear`, {});
  }

  async getAttribute(sessionId: string, elementId: string, name: string): Promise<string | null> {
    const sid = encodeURIComponent(sessionId);
    const eid = encodeURIComponent(elementId);
    return this.call<string | null>(
      "GET",
      `/session/${sid}/element/${eid}/attribute/${encodeURIComponent(name)}`,
    );
  }

  async back(sessionId: string): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/back`, {});
  }

  async hideKeyboard(sessionId: string): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/appium/device/hide_keyboard`, {});
  }

  async getContexts(sessionId: string): Promise<string[]> {
    const sid = encodeURIComponent(sessionId);
    return this.call<string[]>("GET", `/session/${sid}/contexts`);
  }

  async switchContext(sessionId: string, name: string): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/context`, { name });
  }

  async activateApp(sessionId: string, appId: string): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/appium/device/activate_app`, { appId });
  }

  async terminateApp(sessionId: string, appId: string): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/appium/device/terminate_app`, { appId });
  }

  async swipePoints(
    sessionId: string,
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    durationMs = 400,
  ): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/actions`, {
      actions: [
        {
          type: "pointer",
          id: "finger1",
          parameters: { pointerType: "touch" },
          actions: [
            { type: "pointerMove", duration: 0, x: startX, y: startY },
            { type: "pointerDown", button: 0 },
            { type: "pause", duration: 50 },
            { type: "pointerMove", duration: durationMs, x: endX, y: endY },
            { type: "pointerUp", button: 0 },
          ],
        },
      ],
    });
  }

  async longPressElement(sessionId: string, elementId: string, durationMs = 800): Promise<void> {
    const sid = encodeURIComponent(sessionId);
    await this.call("POST", `/session/${sid}/actions`, {
      actions: [
        {
          type: "pointer",
          id: "finger1",
          parameters: { pointerType: "touch" },
          actions: [
            {
              type: "pointerMove",
              duration: 0,
              origin: { [W3C_ELEMENT_KEY]: elementId },
              x: 0,
              y: 0,
            },
            { type: "pointerDown", button: 0 },
            { type: "pause", duration: durationMs },
            { type: "pointerUp", button: 0 },
          ],
        },
      ],
    });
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
  const client = new AppiumSessionClient(options.serverUrl, options.timeoutMs, {
    headers: options.headers,
    basicAuth: options.basicAuth,
  });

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
      platformVersion: z.string().min(1).optional(),
      udid: z.string().min(1).optional(),
      app: z.string().min(1).optional(),
      appPackage: z.string().min(1).optional(),
      appActivity: z.string().min(1).optional(),
      bundleId: z.string().min(1).optional(),
      noReset: z.boolean().optional(),
      fullReset: z.boolean().optional(),
      autoGrantPermissions: z.boolean().optional(),
      autoAcceptAlerts: z.boolean().optional(),
      extraCapabilities: z.record(z.string(), z.unknown()).optional(),
    }),
    async run(ctx, input) {
      const caps: Record<string, unknown> = {
        platformName: input.platformName,
        "appium:automationName":
          input.automationName ?? (input.platformName === "Android" ? "UiAutomator2" : "XCUITest"),
        "appium:deviceName": input.deviceName,
        ...(input.extraCapabilities ?? {}),
      };
      if (input.platformVersion) caps["appium:platformVersion"] = input.platformVersion;
      if (input.udid) caps["appium:udid"] = input.udid;
      if (input.app) caps["appium:app"] = input.app;
      if (input.appPackage) caps["appium:appPackage"] = input.appPackage;
      if (input.appActivity) caps["appium:appActivity"] = input.appActivity;
      if (input.bundleId) caps["appium:bundleId"] = input.bundleId;
      if (input.noReset !== undefined) caps["appium:noReset"] = input.noReset;
      if (input.fullReset !== undefined) caps["appium:fullReset"] = input.fullReset;
      if (input.autoGrantPermissions !== undefined)
        caps["appium:autoGrantPermissions"] = input.autoGrantPermissions;
      if (input.autoAcceptAlerts !== undefined)
        caps["appium:autoAcceptAlerts"] = input.autoAcceptAlerts;

      const sessionId = await client.createSession(caps);
      ctx.vars[SESSION_VAR_KEY] = sessionId;
      ctx.setStepReport?.({
        kind: "mobile",
        summary: `Started ${input.platformName} session on ${input.deviceName}`,
        metrics: { platform: input.platformName, device: input.deviceName, sessionId },
      });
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
    description:
      "Capture a PNG screenshot from the active Appium 2 session and attach it to run artifacts.",
    inputSchema: z.object({
      sessionId: z.string().optional(),
      name: z.string().min(1).optional(),
    }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      const base64Png = await client.screenshot(sid);
      const buf = Buffer.from(base64Png, "base64");
      const savedPath = ctx.attachScreenshot
        ? await ctx.attachScreenshot(input.name ?? "mobile-screen", buf)
        : undefined;
      ctx.setStepReport?.({
        kind: "mobile",
        summary: `Captured mobile screenshot (${buf.length} bytes)`,
        metrics: { bytes: buf.length, ...(savedPath ? { path: savedPath } : {}) },
      });
      return { bytes: buf.length, ...(savedPath ? { path: savedPath } : {}) };
    },
  });

  const waitForElement = defineAction({
    id: "mobile.waitForElement",
    scope: "global",
    capability: "mobile",
    label: "Wait for Mobile Element",
    riskLevel: "safe",
    description: "Poll Appium 2 until a mobile element appears within timeoutMs.",
    inputSchema: z
      .object({
        ...MobileTargetFields,
        timeoutMs: z.number().int().positive().max(60_000).optional().default(5000),
      })
      .refine((d) => Boolean(d.selector) || Boolean(d.value), {
        message: "Provide either `selector` or `value`.",
      }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      const target = resolveMobileTarget(input);
      const eid = await client.findElementWithWait(
        sid,
        target.using as MobileLocatorStrategy,
        target.value,
        input.timeoutMs,
      );
      return { found: target.value, elementId: eid };
    },
  });

  const waitForHidden = defineAction({
    id: "mobile.waitForHidden",
    scope: "global",
    capability: "mobile",
    label: "Wait for Mobile Element Hidden",
    riskLevel: "safe",
    description: "Poll Appium 2 until a mobile element disappears or is hidden.",
    inputSchema: z
      .object({
        ...MobileTargetFields,
        timeoutMs: z.number().int().positive().max(60_000).optional().default(5000),
      })
      .refine((d) => Boolean(d.selector) || Boolean(d.value), {
        message: "Provide either `selector` or `value`.",
      }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      const target = resolveMobileTarget(input);
      await client.waitForHidden(
        sid,
        target.using as MobileLocatorStrategy,
        target.value,
        input.timeoutMs,
      );
      return { hidden: target.value };
    },
  });

  const assertNotVisible = defineAction({
    id: "mobile.assertNotVisible",
    scope: "global",
    capability: "mobile",
    label: "Assert Mobile Element Not Visible",
    riskLevel: "safe",
    description: "Assert that a mobile element is absent or not displayed.",
    inputSchema: z
      .object(MobileTargetFields)
      .refine((d) => Boolean(d.selector) || Boolean(d.value), {
        message: "Provide either `selector` or `value`.",
      }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      const target = resolveMobileTarget(input);
      let displayed = false;
      try {
        const eid = await client.findElement(
          sid,
          target.using as MobileLocatorStrategy,
          target.value,
        );
        displayed = await client.isDisplayed(sid, eid);
      } catch {
        displayed = false;
      }
      if (displayed) {
        throw new Error(`Expected mobile element "${target.value}" not to be visible.`);
      }
      return { notVisible: target.value };
    },
  });

  const clear = defineAction({
    id: "mobile.clear",
    scope: "global",
    capability: "mobile",
    label: "Clear Mobile Input",
    riskLevel: "safe",
    description: "Clear text from a mobile input element.",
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
      await client.clearElement(sid, eid);
      return { cleared: target.value };
    },
  });

  const getText = defineAction({
    id: "mobile.getText",
    scope: "global",
    capability: "mobile",
    label: "Get Mobile Element Text",
    riskLevel: "safe",
    description: "Read the text content of a mobile element (use saveAs to store in $vars).",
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
      return { text: await client.getText(sid, eid) };
    },
  });

  const getAttribute = defineAction({
    id: "mobile.getAttribute",
    scope: "global",
    capability: "mobile",
    label: "Get Mobile Attribute",
    riskLevel: "safe",
    description: "Read an attribute from a mobile element (e.g. enabled, checked, content-desc).",
    inputSchema: z
      .object({
        ...MobileTargetFields,
        attribute: z.string().min(1),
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
      const value = await client.getAttribute(sid, eid, input.attribute);
      return { attribute: input.attribute, value };
    },
  });

  const swipe = defineAction({
    id: "mobile.swipe",
    scope: "global",
    capability: "mobile",
    label: "Swipe Touch Screen",
    riskLevel: "safe",
    description: "Perform a W3C touch swipe gesture from (startX, startY) to (endX, endY).",
    inputSchema: z.object({
      sessionId: z.string().optional(),
      startX: z.number().int().min(0),
      startY: z.number().int().min(0),
      endX: z.number().int().min(0),
      endY: z.number().int().min(0),
      durationMs: z.number().int().positive().max(5000).optional().default(400),
    }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      await client.swipePoints(
        sid,
        input.startX,
        input.startY,
        input.endX,
        input.endY,
        input.durationMs,
      );
      return { swiped: true };
    },
  });

  const longPress = defineAction({
    id: "mobile.longPress",
    scope: "global",
    capability: "mobile",
    label: "Long Press Mobile Element",
    riskLevel: "safe",
    description: "Perform a W3C touch long-press gesture on a mobile element.",
    inputSchema: z
      .object({
        ...MobileTargetFields,
        durationMs: z.number().int().positive().max(5000).optional().default(800),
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
      await client.longPressElement(sid, eid, input.durationMs);
      return { longPressed: target.value };
    },
  });

  const back = defineAction({
    id: "mobile.back",
    scope: "global",
    capability: "mobile",
    label: "Navigate Back (Mobile)",
    riskLevel: "safe",
    description: "Press the device back button / navigate back in Appium 2.",
    inputSchema: z.object({ sessionId: z.string().optional() }),
    async run(ctx, input) {
      await client.back(requireSessionId(ctx, input.sessionId));
      return { back: true };
    },
  });

  const hideKeyboard = defineAction({
    id: "mobile.hideKeyboard",
    scope: "global",
    capability: "mobile",
    label: "Hide Mobile Keyboard",
    riskLevel: "safe",
    description: "Dismiss the on-screen keyboard on the mobile device.",
    inputSchema: z.object({ sessionId: z.string().optional() }),
    async run(ctx, input) {
      await client.hideKeyboard(requireSessionId(ctx, input.sessionId));
      return { hidden: true };
    },
  });

  const getContexts = defineAction({
    id: "mobile.getContexts",
    scope: "global",
    capability: "mobile",
    label: "Get Mobile Contexts",
    riskLevel: "safe",
    description: "List available NATIVE_APP and WEBVIEW contexts in a hybrid mobile app.",
    inputSchema: z.object({ sessionId: z.string().optional() }),
    async run(ctx, input) {
      const contexts = await client.getContexts(requireSessionId(ctx, input.sessionId));
      return { contexts };
    },
  });

  const switchContext = defineAction({
    id: "mobile.switchContext",
    scope: "global",
    capability: "mobile",
    label: "Switch Mobile Context",
    riskLevel: "safe",
    description: "Switch between NATIVE_APP and WEBVIEW_* contexts.",
    inputSchema: z.object({
      sessionId: z.string().optional(),
      name: z.string().min(1),
    }),
    async run(ctx, input) {
      await client.switchContext(requireSessionId(ctx, input.sessionId), input.name);
      return { context: input.name };
    },
  });

  const launchApp = defineAction({
    id: "mobile.launchApp",
    scope: "global",
    capability: "mobile",
    label: "Launch / Activate Mobile App",
    riskLevel: "active",
    description: "Activate or bring a mobile app (package / bundleId) to the foreground.",
    inputSchema: z.object({
      sessionId: z.string().optional(),
      appId: z.string().min(1),
    }),
    async run(ctx, input) {
      await client.activateApp(requireSessionId(ctx, input.sessionId), input.appId);
      return { launched: input.appId };
    },
  });

  const terminateApp = defineAction({
    id: "mobile.terminateApp",
    scope: "global",
    capability: "mobile",
    label: "Terminate Mobile App",
    riskLevel: "active",
    description: "Terminate a running mobile app by package / bundleId.",
    inputSchema: z.object({
      sessionId: z.string().optional(),
      appId: z.string().min(1),
    }),
    async run(ctx, input) {
      await client.terminateApp(requireSessionId(ctx, input.sessionId), input.appId);
      return { terminated: input.appId };
    },
  });

  const scrollToElement = defineAction({
    id: "mobile.scrollToElement",
    scope: "global",
    capability: "mobile",
    label: "Scroll to Mobile Element",
    riskLevel: "safe",
    description:
      "Swipe up or down repeatedly until the target mobile element appears (up to maxSwipes).",
    inputSchema: z
      .object({
        ...MobileTargetFields,
        direction: z.enum(["down", "up"]).optional().default("down"),
        maxSwipes: z.number().int().min(1).max(20).optional().default(5),
      })
      .refine((d) => Boolean(d.selector) || Boolean(d.value), {
        message: "Provide either `selector` or `value`.",
      }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      const target = resolveMobileTarget(input);
      const startY = input.direction === "down" ? 1200 : 400;
      const endY = input.direction === "down" ? 400 : 1200;
      for (let i = 0; i <= input.maxSwipes; i++) {
        try {
          const eid = await client.findElement(
            sid,
            target.using as MobileLocatorStrategy,
            target.value,
          );
          if (await client.isDisplayed(sid, eid)) {
            return { found: target.value, swipes: i };
          }
        } catch {
          // continue swiping
        }
        if (i < input.maxSwipes) {
          await client.swipePoints(sid, 300, startY, 300, endY, 400);
        }
      }
      throw new Error(
        `Mobile element "${target.value}" not visible after ${input.maxSwipes} ${input.direction} swipe(s).`,
      );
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

  const getPageSource = defineAction({
    id: "mobile.getPageSource",
    scope: "global",
    capability: "mobile",
    label: "Mobile Page Source (XML)",
    riskLevel: "safe",
    description: "Retrieve the current native mobile UI hierarchy XML source from Appium.",
    inputSchema: z.object({ sessionId: z.string().optional() }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      const xml = await client.getPageSource(sid);
      return { sessionId: sid, xml };
    },
  });

  const tapAt = defineAction({
    id: "mobile.tapAt",
    scope: "global",
    capability: "mobile",
    label: "Tap Coordinates",
    riskLevel: "safe",
    description: "Tap exact screen coordinates (x, y) via W3C touch pointer action.",
    inputSchema: z.object({
      x: z.number().nonnegative(),
      y: z.number().nonnegative(),
      sessionId: z.string().optional(),
    }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      await client.tapAt(sid, input.x, input.y);
      return { tappedAt: { x: input.x, y: input.y } };
    },
  });

  const pressKeyCode = defineAction({
    id: "mobile.pressKeyCode",
    scope: "global",
    capability: "mobile",
    label: "Press Android KeyCode",
    riskLevel: "safe",
    description: "Send an Android hardware keycode (e.g. 66=Enter, 4=Back, 3=Home).",
    inputSchema: z.object({
      keycode: z.number().int().nonnegative(),
      sessionId: z.string().optional(),
    }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      await client.pressKeyCode(sid, input.keycode);
      return { keycode: input.keycode };
    },
  });

  const acceptAlert = defineAction({
    id: "mobile.acceptAlert",
    scope: "global",
    capability: "mobile",
    label: "Accept Mobile Alert",
    riskLevel: "safe",
    description: "Accept the currently displayed native mobile alert/permission dialog.",
    inputSchema: z.object({ sessionId: z.string().optional() }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      await client.acceptAlert(sid);
      return { accepted: true };
    },
  });

  const dismissAlert = defineAction({
    id: "mobile.dismissAlert",
    scope: "global",
    capability: "mobile",
    label: "Dismiss Mobile Alert",
    riskLevel: "safe",
    description: "Dismiss the currently displayed native mobile alert/permission dialog.",
    inputSchema: z.object({ sessionId: z.string().optional() }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      await client.dismissAlert(sid);
      return { dismissed: true };
    },
  });

  const assertState = defineAction({
    id: "mobile.assertState",
    scope: "global",
    capability: "mobile",
    label: "Assert Mobile Element State",
    riskLevel: "safe",
    description: "Assert element state (enabled, selected, checked, attribute, or count).",
    inputSchema: z
      .object({
        ...MobileTargetFields,
        check: z.enum(["enabled", "selected", "checked", "attribute", "count"]),
        expected: z.union([z.boolean(), z.string(), z.number()]).optional(),
        attribute: z.string().optional(),
        timeoutMs: z.number().int().positive().default(5000),
      })
      .refine((d) => Boolean(d.selector) || Boolean(d.value), {
        message: "Provide either `selector` or `value`.",
      }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      const target = resolveMobileTarget(input);
      if (input.check === "count") {
        const els = await client.findElements(sid, target.using, target.value);
        const expectedCount = Number(input.expected ?? 1);
        if (els.length !== expectedCount) {
          throw new Error(
            `mobile.assertState(count) failed: expected ${expectedCount}, got ${els.length}.`,
          );
        }
        return { count: els.length };
      }
      const eid = await client.findElementWithWait(
        sid,
        target.using as MobileLocatorStrategy,
        target.value,
        input.timeoutMs,
      );
      const parseBool = (v: unknown, def = true) =>
        v === undefined ? def : typeof v === "string" ? v.toLowerCase() === "true" : Boolean(v);
      if (input.check === "enabled") {
        const val = await client.isElementEnabled(sid, eid);
        const exp = parseBool(input.expected, true);
        if (val !== exp)
          throw new Error(`mobile.assertState(enabled): expected ${exp}, got ${val}.`);
        return { enabled: val };
      }
      if (input.check === "selected" || input.check === "checked") {
        const val =
          input.check === "selected"
            ? await client.isElementSelected(sid, eid)
            : (await client.getAttribute(sid, eid, "checked")) === "true" ||
              (await client.isElementSelected(sid, eid));
        const exp = parseBool(input.expected, true);
        if (val !== exp) {
          throw new Error(`mobile.assertState(${input.check}): expected ${exp}, got ${val}.`);
        }
        return { [input.check]: val };
      }
      const attrName = input.attribute ?? "text";
      const actual = await client.getAttribute(sid, eid, attrName);
      if (input.expected !== undefined && actual !== String(input.expected)) {
        throw new Error(
          `mobile.assertState(attribute ${attrName}): expected "${String(input.expected)}", got "${String(actual)}".`,
        );
      }
      return { attribute: attrName, value: actual };
    },
  });

  const installApp = defineAction({
    id: "mobile.installApp",
    scope: "global",
    capability: "mobile",
    label: "Install Mobile App",
    riskLevel: "active",
    description: "Install an APK/IPA/APP bundle onto the device/emulator.",
    inputSchema: z.object({
      appPath: z.string().min(1),
      sessionId: z.string().optional(),
    }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      await client.installApp(sid, input.appPath);
      return { installed: input.appPath };
    },
  });

  const removeApp = defineAction({
    id: "mobile.removeApp",
    scope: "global",
    capability: "mobile",
    label: "Remove Mobile App",
    riskLevel: "active",
    description: "Uninstall an app by packageName or bundleId.",
    inputSchema: z.object({
      appId: z.string().min(1),
      sessionId: z.string().optional(),
    }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      await client.removeApp(sid, input.appId);
      return { removed: input.appId };
    },
  });

  const backgroundApp = defineAction({
    id: "mobile.backgroundApp",
    scope: "global",
    capability: "mobile",
    label: "Background Mobile App",
    riskLevel: "safe",
    description: "Send the active app to the background for N seconds (-1 keeps in background).",
    inputSchema: z.object({
      seconds: z.number().int().min(-1).max(300).default(3),
      sessionId: z.string().optional(),
    }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      await client.backgroundApp(sid, input.seconds);
      return { backgroundedSeconds: input.seconds };
    },
  });

  const openDeepLink = defineAction({
    id: "mobile.openDeepLink",
    scope: "global",
    capability: "mobile",
    label: "Open Mobile Deep Link",
    riskLevel: "safe",
    description: "Open an app deep link / universal link via Appium `mobile: deepLink`.",
    inputSchema: z.object({
      url: z.string().min(1),
      packageOrBundleId: z.string().min(1),
      sessionId: z.string().optional(),
    }),
    async run(ctx, input) {
      const sid = requireSessionId(ctx, input.sessionId);
      await client.executeScript(sid, "mobile: deepLink", [
        { url: input.url, package: input.packageOrBundleId, bundleId: input.packageOrBundleId },
      ]);
      return { deepLink: input.url };
    },
  });

  const DEFAULT_MOBILE_EXECUTE_ALLOWLIST = new Set([
    "mobile: deepLink",
    "mobile: scroll",
    "mobile: swipeGesture",
    "mobile: dragGesture",
    "mobile: pinchOpenGesture",
    "mobile: pinchCloseGesture",
    "mobile: longClickGesture",
    "mobile: pressButton",
    "mobile: changePermissions",
    "mobile: deviceInfo",
    "mobile: getPerformanceData",
    "mobile: activateApp",
    "mobile: terminateApp",
    "mobile: queryAppState",
  ]);

  const execute = defineAction({
    id: "mobile.execute",
    scope: "global",
    capability: "mobile",
    label: "Execute Appium Mobile Command",
    riskLevel: "active",
    description:
      "Execute an allowlisted Appium `mobile:*` extension command (extended via limits.mobile.executeAllowlist).",
    inputSchema: z.object({
      script: z.string().min(1),
      args: z.record(z.string(), z.unknown()).optional(),
      sessionId: z.string().optional(),
    }),
    async run(ctx, input) {
      const allowed = new Set([
        ...DEFAULT_MOBILE_EXECUTE_ALLOWLIST,
        ...(ctx.limits?.mobile.executeAllowlist ?? []),
      ]);
      if (!allowed.has(input.script)) {
        throw new QakitError({
          code: "SECURITY_ERROR",
          actionId: "mobile.execute",
          message: `Appium script "${input.script}" is not in the allowlist.`,
          hint: `Use one of: ${Array.from(allowed).join(", ")} (or add to limits.mobile.executeAllowlist in qakit.config.ts).`,
        });
      }
      const sid = requireSessionId(ctx, input.sessionId);
      const result = await client.executeScript(sid, input.script, input.args ? [input.args] : []);
      return { script: input.script, result };
    },
  });

  return [
    startSession,
    tap,
    tapAt,
    fill,
    clear,
    assertText,
    assertVisible,
    assertNotVisible,
    assertState,
    waitForElement,
    waitForHidden,
    getText,
    getAttribute,
    getPageSource,
    swipe,
    scrollToElement,
    longPress,
    back,
    pressKeyCode,
    hideKeyboard,
    acceptAlert,
    dismissAlert,
    getContexts,
    switchContext,
    launchApp,
    terminateApp,
    installApp,
    removeApp,
    backgroundApp,
    openDeepLink,
    execute,
    screenshot,
    closeSession,
  ];
}

export const mobileActions: ActionDefinition[] = createMobileActions();

export function mobilePlugin(options: MobilePluginOptions = {}): QakitPlugin {
  return {
    id: "@qakit-pw/mobile",
    capability: "mobile",
    version: "0.2.0",
    actions: createMobileActions(options),
  };
}
