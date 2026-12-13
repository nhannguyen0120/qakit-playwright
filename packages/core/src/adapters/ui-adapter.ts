import fs from "node:fs/promises";
import path from "node:path";
import { expect } from "@playwright/test";
import {
  type Browser,
  type BrowserContext,
  chromium,
  firefox,
  type Locator,
  type Page,
  webkit,
} from "playwright";
import type {
  CookieInput,
  MockRouteResponse,
  UiAdapter,
  UiClickOptions,
  UiLocatorCommandMethod,
  UiSelectOptionValue,
} from "../actions/types.js";
import type { BrowserContextConfig } from "../config.js";
import { QakitError, wrapError } from "../errors.js";
import { QakitLogger } from "../logger.js";
import { resolveSafePath } from "../security/path-guard.js";
import { formatLocator, type LocatorInput, resolvePlaywrightLocator } from "./locator-builder.js";

export type BrowserEngineName = "chromium" | "firefox" | "webkit";

export interface ManagedBrowserSession {
  readonly ui: UiAdapter;
  close(): Promise<void>;
}

export interface LaunchBrowserOptions {
  readonly browserType?: BrowserEngineName;
  readonly headed?: boolean;
  readonly slowMo?: number;
  readonly workspaceRoot?: string;
  readonly storageStatePath?: string;
  readonly contextConfig?: BrowserContextConfig;
  /** Optional worker-scoped Browser reused across tests (closes only BrowserContext). */
  readonly sharedBrowser?: Browser;
  readonly logger?: QakitLogger;
}

function getBrowserLauncher(name: BrowserEngineName) {
  if (name === "firefox") return firefox;
  if (name === "webkit") return webkit;
  return chromium;
}

export function getPlaywrightExecutablePath(browserType: BrowserEngineName = "chromium"): string {
  return getBrowserLauncher(browserType).executablePath();
}

export async function launchSharedBrowser(
  options: { browserType?: BrowserEngineName; headed?: boolean; slowMo?: number } = {},
): Promise<Browser> {
  const launcher = getBrowserLauncher(options.browserType ?? "chromium");
  return launcher.launch({
    headless: !options.headed,
    ...(options.slowMo && options.slowMo > 0 ? { slowMo: options.slowMo } : {}),
  });
}

export async function launchPlaywrightSession(
  baseUrl: string,
  options: LaunchBrowserOptions = {},
): Promise<ManagedBrowserSession> {
  const workspaceRoot = options.workspaceRoot ?? process.cwd();
  const rawStorageState = options.storageStatePath ?? options.contextConfig?.storageStatePath;
  const storageState = rawStorageState
    ? resolveSafePath(workspaceRoot, rawStorageState)
    : undefined;

  const ownsBrowser = !options.sharedBrowser;
  const browser: Browser =
    options.sharedBrowser ??
    (await launchSharedBrowser({
      browserType: options.browserType,
      headed: options.headed,
      slowMo: options.slowMo,
    }));

  let browserCtx: BrowserContext | undefined;
  try {
    browserCtx = await browser.newContext({
      baseURL: baseUrl,
      ...(options.contextConfig?.ignoreHTTPSErrors !== undefined
        ? { ignoreHTTPSErrors: options.contextConfig.ignoreHTTPSErrors }
        : {}),
      ...(options.contextConfig?.viewport ? { viewport: options.contextConfig.viewport } : {}),
      ...(options.contextConfig?.locale ? { locale: options.contextConfig.locale } : {}),
      ...(options.contextConfig?.timezoneId
        ? { timezoneId: options.contextConfig.timezoneId }
        : {}),
      ...(storageState ? { storageState } : {}),
    });
    const page = await browserCtx.newPage();
    return {
      ui: new PlaywrightUiAdapter(
        page,
        browserCtx,
        baseUrl,
        workspaceRoot,
        options.logger ?? new QakitLogger("silent"),
      ),
      async close() {
        await Promise.allSettled([browserCtx?.close(), ownsBrowser ? browser.close() : undefined]);
      },
    };
  } catch (err) {
    await Promise.allSettled([browserCtx?.close(), ownsBrowser ? browser.close() : undefined]);
    throw wrapError(err, {
      code: "SESSION_ERROR",
      hint: "Failed to launch Playwright browser session. Verify Playwright browsers are installed.",
    });
  }
}

/**
 * Full Playwright-native UI adapter abstracting Page, LocatorBuilder, BrowserContext,
 * web-first `expect()` assertions, network routing, cookies/storage, and tracing,
 * with structured logging and rich `QakitError` diagnostics on every method.
 */
export class PlaywrightUiAdapter implements UiAdapter {
  constructor(
    public page: Page,
    public readonly context: BrowserContext,
    private readonly baseUrl: string,
    private readonly workspaceRoot: string = process.cwd(),
    private readonly logger: QakitLogger = new QakitLogger("silent"),
  ) {}

  locate(input: LocatorInput, options: { defaultFirst?: boolean } = {}): Locator {
    return resolvePlaywrightLocator(this.page, input, options);
  }

  private async runUi<T>(
    method: string,
    target: LocatorInput | string | undefined,
    hint: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    const label =
      target === undefined
        ? undefined
        : typeof target === "string"
          ? target
          : formatLocator(target);
    this.logger.debug(`ui.${method}`, label ? { target: label } : undefined);
    try {
      return await fn();
    } catch (err) {
      const wrapped = wrapError(err, {
        code: "UI_ACTION_ERROR",
        actionId: `ui.${method}`,
        locator: label,
        hint,
      });
      this.logger.error(`ui.${method} failed`, { code: wrapped.code, target: label });
      throw wrapped;
    }
  }

  // --- Navigation & Page ---

  async goto(
    url: string,
    waitUntil: "load" | "domcontentloaded" | "networkidle" = "domcontentloaded",
  ): Promise<void> {
    await this.runUi("goto", url, "Verify baseUrl and target path are reachable.", async () => {
      await this.page.goto(url, { waitUntil });
    });
  }

  async reload(): Promise<void> {
    await this.runUi("reload", undefined, "Page reload failed.", async () => {
      await this.page.reload({ waitUntil: "domcontentloaded" });
    });
  }

  async goBack(): Promise<void> {
    await this.runUi("goBack", undefined, "Browser history goBack failed.", async () => {
      await this.page.goBack({ waitUntil: "domcontentloaded" });
    });
  }

  async goForward(): Promise<void> {
    await this.runUi("goForward", undefined, "Browser history goForward failed.", async () => {
      await this.page.goForward({ waitUntil: "domcontentloaded" });
    });
  }

  async waitForUrl(urlPattern: string, timeoutMs = 5000): Promise<void> {
    await this.runUi(
      "waitForUrl",
      urlPattern,
      `URL did not match "${urlPattern}" within ${timeoutMs}ms.`,
      async () => {
        await this.page.waitForURL(urlPattern, { timeout: timeoutMs });
      },
    );
  }

  async waitForLoadState(
    state: "load" | "domcontentloaded" | "networkidle" = "load",
  ): Promise<void> {
    await this.runUi("waitForLoadState", state, `Page did not reach "${state}".`, async () => {
      await this.page.waitForLoadState(state);
    });
  }

  getUrl(): string {
    return this.page.url();
  }

  async getTitle(): Promise<string> {
    return this.runUi("getTitle", undefined, "Failed to read page title.", () => this.page.title());
  }

  async setViewport(width: number, height: number): Promise<void> {
    await this.runUi("setViewport", `${width}x${height}`, "Failed to set viewport.", async () => {
      await this.page.setViewportSize({ width, height });
    });
  }

  async screenshot(relativePath: string, fullPage = false): Promise<string> {
    return this.runUi(
      "screenshot",
      relativePath,
      "Use a workspace-relative .png/.jpg/.jpeg path.",
      async () => {
        if (!/\.(png|jpe?g)$/i.test(relativePath)) {
          throw new QakitError({
            code: "SECURITY_ERROR",
            message: `Invalid screenshot path "${relativePath}": file must end with .png, .jpg, or .jpeg.`,
            hint: 'Use a path like "artifacts/page.png".',
          });
        }
        const safePath = resolveSafePath(this.workspaceRoot, relativePath);
        await fs.mkdir(path.dirname(safePath), { recursive: true });
        await this.page.screenshot({ path: safePath, fullPage });
        return safePath;
      },
    );
  }

  // --- Interactions ---

  async click(selector: LocatorInput, options?: UiClickOptions): Promise<void> {
    await this.runUi("click", selector, "Verify the element exists and is clickable.", async () => {
      await this.locate(selector, { defaultFirst: true }).click({
        button: options?.button,
        modifiers: options?.modifiers,
        position: options?.position,
        clickCount: options?.clickCount,
        delay: options?.delayMs,
        force: options?.force,
        trial: options?.trial,
        timeout: options?.timeoutMs,
      });
    });
  }

  async dblclick(selector: LocatorInput, options?: UiClickOptions): Promise<void> {
    await this.runUi("dblclick", selector, "Verify the element is clickable.", async () => {
      await this.locate(selector, { defaultFirst: true }).dblclick({
        button: options?.button,
        modifiers: options?.modifiers,
        position: options?.position,
        delay: options?.delayMs,
        force: options?.force,
        trial: options?.trial,
        timeout: options?.timeoutMs,
      });
    });
  }

  async hover(
    selector: LocatorInput,
    options?: Omit<UiClickOptions, "button" | "clickCount" | "delayMs">,
  ): Promise<void> {
    await this.runUi("hover", selector, "Verify the element is visible.", async () => {
      await this.locate(selector, { defaultFirst: true }).hover({
        modifiers: options?.modifiers,
        position: options?.position,
        force: options?.force,
        trial: options?.trial,
        timeout: options?.timeoutMs,
      });
    });
  }

  async fill(selector: LocatorInput, value: string): Promise<void> {
    await this.runUi("fill", selector, "Verify the input element is editable.", async () => {
      await this.locate(selector, { defaultFirst: true }).fill(value);
    });
  }

  async type(selector: LocatorInput, text: string, delayMs?: number): Promise<void> {
    await this.runUi("type", selector, "Verify the input element is editable.", async () => {
      await this.locate(selector, { defaultFirst: true }).pressSequentially(text, {
        delay: delayMs,
      });
    });
  }

  async clear(selector: LocatorInput): Promise<void> {
    await this.runUi("clear", selector, "Verify the input element is editable.", async () => {
      await this.locate(selector, { defaultFirst: true }).clear();
    });
  }

  async press(selector: LocatorInput, key: string): Promise<void> {
    await this.runUi("press", selector, `Failed to press key "${key}".`, async () => {
      await this.locate(selector, { defaultFirst: true }).press(key);
    });
  }

  async check(selector: LocatorInput): Promise<void> {
    await this.runUi(
      "check",
      selector,
      "Verify checkbox/radio is visible and enabled.",
      async () => {
        await this.locate(selector, { defaultFirst: true }).check();
      },
    );
  }

  async uncheck(selector: LocatorInput): Promise<void> {
    await this.runUi("uncheck", selector, "Verify checkbox is visible and enabled.", async () => {
      await this.locate(selector, { defaultFirst: true }).uncheck();
    });
  }

  async setChecked(selector: LocatorInput, checked: boolean): Promise<void> {
    await this.runUi(
      "setChecked",
      selector,
      "Verify checkbox/radio is visible and enabled.",
      async () => {
        await this.locate(selector, { defaultFirst: true }).setChecked(checked);
      },
    );
  }

  async selectOption(selector: LocatorInput, value: UiSelectOptionValue): Promise<string[]> {
    return this.runUi(
      "selectOption",
      selector,
      "Verify the <select> element contains the requested option value/label.",
      () =>
        this.locate(selector, { defaultFirst: true }).selectOption(
          value as Parameters<Locator["selectOption"]>[0],
        ),
    );
  }

  async uploadFile(selector: LocatorInput, files: string | string[]): Promise<void> {
    await this.runUi(
      "uploadFile",
      selector,
      "Verify file path is inside the workspace and matches a file input.",
      async () => {
        const list = Array.isArray(files) ? files : [files];
        const safeFiles = list.map((f) => resolveSafePath(this.workspaceRoot, f));
        await this.locate(selector, { defaultFirst: true }).setInputFiles(safeFiles);
      },
    );
  }

  async dragAndDrop(sourceSelector: LocatorInput, targetSelector: LocatorInput): Promise<void> {
    await this.runUi(
      "dragAndDrop",
      sourceSelector,
      `Verify both source (${formatLocator(sourceSelector)}) and target (${formatLocator(targetSelector)}) are visible.`,
      async () => {
        await this.locate(sourceSelector, { defaultFirst: true }).dragTo(
          this.locate(targetSelector, { defaultFirst: true }),
        );
      },
    );
  }

  async focus(selector: LocatorInput): Promise<void> {
    await this.runUi("focus", selector, "Verify element can receive focus.", async () => {
      await this.locate(selector, { defaultFirst: true }).focus();
    });
  }

  async scrollIntoView(selector: LocatorInput): Promise<void> {
    await this.runUi("scrollIntoView", selector, "Element could not be scrolled.", async () => {
      await this.locate(selector, { defaultFirst: true }).scrollIntoViewIfNeeded();
    });
  }

  // --- Queries & Waits ---

  async waitForSelector(
    selector: LocatorInput,
    state: "attached" | "detached" | "visible" | "hidden" = "visible",
    timeoutMs = 5000,
  ): Promise<void> {
    await this.runUi(
      "waitForSelector",
      selector,
      `Element did not reach state "${state}" within ${timeoutMs}ms.`,
      async () => {
        await this.locate(selector, { defaultFirst: true }).waitFor({ state, timeout: timeoutMs });
      },
    );
  }

  async getText(selector: LocatorInput): Promise<string> {
    return this.runUi("getText", selector, "Element not found to read text.", async () =>
      (await this.locate(selector, { defaultFirst: true }).innerText()).trim(),
    );
  }

  async getAttribute(selector: LocatorInput, name: string): Promise<string | null> {
    return this.runUi("getAttribute", selector, `Failed to read attribute "${name}".`, () =>
      this.locate(selector, { defaultFirst: true }).getAttribute(name),
    );
  }

  async getInputValue(selector: LocatorInput): Promise<string> {
    return this.runUi("getInputValue", selector, "Element is not a readable input.", () =>
      this.locate(selector, { defaultFirst: true }).inputValue(),
    );
  }

  async count(selector: LocatorInput): Promise<number> {
    return this.runUi("count", selector, "Failed to count matching elements.", () =>
      this.locate(selector, { defaultFirst: false }).count(),
    );
  }

  // --- Playwright Web-First Assertions ---

  async assertVisible(selector: LocatorInput, timeoutMs = 5000): Promise<void> {
    await this.runUi(
      "assertVisible",
      selector,
      `Expected element to be visible within ${timeoutMs}ms.`,
      async () => {
        await expect(this.locate(selector, { defaultFirst: true })).toBeVisible({
          timeout: timeoutMs,
        });
      },
    );
  }

  async assertHidden(selector: LocatorInput, timeoutMs = 5000): Promise<void> {
    await this.runUi(
      "assertHidden",
      selector,
      `Expected element to be hidden within ${timeoutMs}ms.`,
      async () => {
        await expect(this.locate(selector, { defaultFirst: true })).toBeHidden({
          timeout: timeoutMs,
        });
      },
    );
  }

  async assertEnabled(selector: LocatorInput, timeoutMs = 5000): Promise<void> {
    await this.runUi(
      "assertEnabled",
      selector,
      `Expected element to be enabled within ${timeoutMs}ms.`,
      async () => {
        await expect(this.locate(selector, { defaultFirst: true })).toBeEnabled({
          timeout: timeoutMs,
        });
      },
    );
  }

  async assertDisabled(selector: LocatorInput, timeoutMs = 5000): Promise<void> {
    await this.runUi(
      "assertDisabled",
      selector,
      `Expected element to be disabled within ${timeoutMs}ms.`,
      async () => {
        await expect(this.locate(selector, { defaultFirst: true })).toBeDisabled({
          timeout: timeoutMs,
        });
      },
    );
  }

  async assertChecked(selector: LocatorInput, checked = true, timeoutMs = 5000): Promise<void> {
    await this.runUi(
      "assertChecked",
      selector,
      `Expected checked=${String(checked)} within ${timeoutMs}ms.`,
      async () => {
        await expect(this.locate(selector, { defaultFirst: true })).toBeChecked({
          checked,
          timeout: timeoutMs,
        });
      },
    );
  }

  async assertText(
    selector: LocatorInput,
    expected: string,
    exact = false,
    timeoutMs = 5000,
  ): Promise<void> {
    await this.runUi(
      "assertText",
      selector,
      `Expected text ${exact ? "to equal" : "to include"} ${JSON.stringify(expected)}.`,
      async () => {
        const locator = this.locate(selector, { defaultFirst: true });
        if (exact) {
          await expect(locator).toHaveText(expected, { timeout: timeoutMs });
        } else {
          await expect(locator).toContainText(expected, { timeout: timeoutMs });
        }
      },
    );
  }

  async assertValue(selector: LocatorInput, expected: string, timeoutMs = 5000): Promise<void> {
    await this.runUi(
      "assertValue",
      selector,
      `Expected input value ${JSON.stringify(expected)}.`,
      async () => {
        await expect(this.locate(selector, { defaultFirst: true })).toHaveValue(expected, {
          timeout: timeoutMs,
        });
      },
    );
  }

  async assertAttribute(
    selector: LocatorInput,
    name: string,
    expected: string,
    timeoutMs = 5000,
  ): Promise<void> {
    await this.runUi(
      "assertAttribute",
      selector,
      `Expected attribute "${name}"=${JSON.stringify(expected)}.`,
      async () => {
        await expect(this.locate(selector, { defaultFirst: true })).toHaveAttribute(
          name,
          expected,
          { timeout: timeoutMs },
        );
      },
    );
  }

  async assertCount(selector: LocatorInput, expected: number, timeoutMs = 5000): Promise<void> {
    await this.runUi(
      "assertCount",
      selector,
      `Expected ${expected} matching element(s).`,
      async () => {
        await expect(this.locate(selector, { defaultFirst: false })).toHaveCount(expected, {
          timeout: timeoutMs,
        });
      },
    );
  }

  async assertClass(
    selector: LocatorInput,
    expected: string | string[],
    timeoutMs = 5000,
  ): Promise<void> {
    await this.runUi("assertClass", selector, "Expected matching CSS class.", async () => {
      await expect(this.locate(selector, { defaultFirst: true })).toHaveClass(expected, {
        timeout: timeoutMs,
      });
    });
  }

  async assertCss(
    selector: LocatorInput,
    name: string,
    value: string,
    timeoutMs = 5000,
  ): Promise<void> {
    await this.runUi("assertCss", selector, `Expected CSS "${name}"="${value}".`, async () => {
      await expect(this.locate(selector, { defaultFirst: true })).toHaveCSS(name, value, {
        timeout: timeoutMs,
      });
    });
  }

  async assertFocused(selector: LocatorInput, timeoutMs = 5000): Promise<void> {
    await this.runUi("assertFocused", selector, "Expected element to be focused.", async () => {
      await expect(this.locate(selector, { defaultFirst: true })).toBeFocused({
        timeout: timeoutMs,
      });
    });
  }

  async assertInViewport(selector: LocatorInput, timeoutMs = 5000): Promise<void> {
    await this.runUi(
      "assertInViewport",
      selector,
      "Expected element to be in viewport.",
      async () => {
        await expect(this.locate(selector, { defaultFirst: true })).toBeInViewport({
          timeout: timeoutMs,
        });
      },
    );
  }

  async locatorCommand(
    selector: LocatorInput,
    method: UiLocatorCommandMethod,
    args: Record<string, unknown> = {},
  ): Promise<unknown> {
    return this.runUi(`locator.${method}`, selector, `Failed locator.${method}.`, async () => {
      const timeout = typeof args.timeoutMs === "number" ? args.timeoutMs : 5000;
      const loc = this.locate(selector, {
        defaultFirst:
          method !== "count" && method !== "allInnerTexts" && method !== "allTextContents",
      });
      switch (method) {
        case "setChecked":
          await loc.setChecked(Boolean(args.checked));
          return { checked: Boolean(args.checked) };
        case "count":
          return await loc.count();
        case "allInnerTexts":
          return await loc.allInnerTexts();
        case "allTextContents":
          return await loc.allTextContents();
        case "boundingBox":
          return await loc.boundingBox();
        case "isVisible":
          return await loc.isVisible();
        case "isEnabled":
          return await loc.isEnabled();
        case "isChecked":
          return await loc.isChecked();
        case "inputValue":
          return await loc.inputValue({ timeout });
        case "toHaveClass":
          await expect(loc).toHaveClass(args.expected as string | string[], { timeout });
          return { matched: true };
        case "toHaveCSS":
          await expect(loc).toHaveCSS(String(args.name ?? ""), String(args.value ?? ""), {
            timeout,
          });
          return { matched: true };
        case "toBeFocused":
          await expect(loc).toBeFocused({ timeout });
          return { focused: true };
        case "toBeInViewport":
          await expect(loc).toBeInViewport({ timeout });
          return { inViewport: true };
        case "toMatchAriaSnapshot":
          await expect(loc).toMatchAriaSnapshot(String(args.expected ?? ""), { timeout });
          return { matched: true };
        case "toHaveAccessibleName":
          await expect(loc).toHaveAccessibleName(String(args.expected ?? ""), { timeout });
          return { matched: true };
      }
    });
  }

  async assertUrl(expected: string, timeoutMs = 5000): Promise<void> {
    await this.runUi("assertUrl", expected, `Expected page URL "${expected}".`, async () => {
      const target = /^https?:\/\//i.test(expected)
        ? expected
        : new URL(
            expected,
            this.baseUrl.endsWith("/") ? this.baseUrl : `${this.baseUrl}/`,
          ).toString();
      await expect(this.page).toHaveURL(target, { timeout: timeoutMs });
    });
  }

  async assertTitle(expected: string, timeoutMs = 5000): Promise<void> {
    await this.runUi("assertTitle", expected, `Expected page title "${expected}".`, async () => {
      await expect(this.page).toHaveTitle(expected, { timeout: timeoutMs });
    });
  }

  // --- Network Mocking, Cookies, Storage & Tracing ---

  async mockRoute(urlPattern: string, response: MockRouteResponse): Promise<void> {
    await this.runUi(
      "mockRoute",
      urlPattern,
      "Failed to register Playwright route mock.",
      async () => {
        await this.page.route(urlPattern, async (route) => {
          if (response.mode === "abort") {
            await route.abort(response.abortErrorCode);
            return;
          }
          if (response.mode === "continue") {
            await route.continue({
              url: response.continueUrl,
              method: response.continueMethod,
              headers: response.continueHeaders,
            });
            return;
          }
          const isObjectBody = response.body !== undefined && typeof response.body !== "string";
          await route.fulfill({
            status: response.status ?? 200,
            contentType: response.contentType ?? (isObjectBody ? "application/json" : "text/plain"),
            headers: response.headers,
            body: isObjectBody
              ? JSON.stringify(response.body)
              : (response.body as string | undefined),
          });
        });
      },
    );
  }

  async unmockRoute(urlPattern: string): Promise<void> {
    await this.runUi("unmockRoute", urlPattern, "Failed to unmock route.", async () => {
      await this.page.unroute(urlPattern);
    });
  }

  async setCookies(cookies: CookieInput[]): Promise<void> {
    await this.runUi(
      "setCookies",
      undefined,
      "Failed to add cookies to BrowserContext.",
      async () => {
        const normalized = cookies.map((c) => ({
          ...c,
          ...(!c.url && !c.domain ? { url: this.baseUrl } : {}),
        }));
        await this.context.addCookies(normalized);
      },
    );
  }

  async clearCookies(): Promise<void> {
    await this.runUi("clearCookies", undefined, "Failed to clear cookies.", async () => {
      await this.context.clearCookies();
    });
  }

  async saveStorageState(relativePath: string): Promise<string> {
    return this.runUi(
      "saveStorageState",
      relativePath,
      "Use a workspace-relative .json path.",
      async () => {
        if (!/\.json$/i.test(relativePath)) {
          throw new QakitError({
            code: "SECURITY_ERROR",
            message: `Invalid storageState path "${relativePath}": file must end with .json.`,
            hint: 'Use a path like "artifacts/auth-state.json".',
          });
        }
        const safePath = resolveSafePath(this.workspaceRoot, relativePath);
        await fs.mkdir(path.dirname(safePath), { recursive: true });
        await this.context.storageState({ path: safePath });
        return safePath;
      },
    );
  }

  async handleDialog(action: "accept" | "dismiss", promptText?: string): Promise<void> {
    await this.runUi(
      "handleDialog",
      action,
      "Failed to register Playwright dialog handler.",
      async () => {
        this.page.once("dialog", async (dialog) => {
          if (action === "accept") {
            await dialog.accept(promptText);
          } else {
            await dialog.dismiss();
          }
        });
      },
    );
  }

  async waitForPopup(
    triggerSelector: LocatorInput,
    timeoutMs = 5000,
    keepOpen = false,
  ): Promise<{ url: string; title: string; tabIndex?: number }> {
    return this.runUi(
      "waitForPopup",
      triggerSelector,
      `No popup tab opened after clicking trigger within ${timeoutMs}ms.`,
      async () => {
        const [popup] = await Promise.all([
          this.context.waitForEvent("page", { timeout: timeoutMs }),
          this.locate(triggerSelector, { defaultFirst: true }).click(),
        ]);
        try {
          await popup.waitForLoadState("domcontentloaded");
          const out = {
            url: popup.url(),
            title: await popup.title(),
            ...(keepOpen ? { tabIndex: this.context.pages().indexOf(popup) } : {}),
          };
          if (keepOpen) {
            this.page = popup;
          }
          return out;
        } finally {
          if (!keepOpen) {
            await popup.close().catch(() => {});
          }
        }
      },
    );
  }

  async downloadFile(
    triggerSelector: LocatorInput,
    saveRelativePath: string,
    timeoutMs = 10000,
  ): Promise<{ path: string; suggestedFilename: string }> {
    return this.runUi(
      "downloadFile",
      triggerSelector,
      `No file download started after clicking trigger within ${timeoutMs}ms.`,
      async () => {
        const normalized = saveRelativePath.replaceAll("\\", "/");
        if (
          /\.(ts|tsx|js|jsx|mjs|cjs|sh|ps1|bat|cmd|exe|dll|so|dylib)$/i.test(normalized) ||
          /(^|\/)(package\.json|pnpm-lock\.yaml|qakit\.config\.|\.git\/)/i.test(normalized)
        ) {
          throw new QakitError({
            code: "SECURITY_ERROR",
            message: `Blocked unsafe download destination "${saveRelativePath}".`,
            hint: 'Save downloads to a non-executable artifact path (e.g. "downloads/report.pdf" or "downloads/export.csv").',
          });
        }
        const safePath = resolveSafePath(this.workspaceRoot, saveRelativePath);
        await fs.mkdir(path.dirname(safePath), { recursive: true });
        const [download] = await Promise.all([
          this.page.waitForEvent("download", { timeout: timeoutMs }),
          this.locate(triggerSelector, { defaultFirst: true }).click(),
        ]);
        await download.saveAs(safePath);
        return { path: safePath, suggestedFilename: download.suggestedFilename() };
      },
    );
  }

  async startTracing(options?: { screenshots?: boolean; snapshots?: boolean }): Promise<void> {
    await this.runUi("startTracing", undefined, "Failed to start Playwright tracing.", async () => {
      await this.context.tracing.start({
        screenshots: options?.screenshots ?? true,
        snapshots: options?.snapshots ?? true,
      });
    });
  }

  async stopTracing(relativePath: string): Promise<string> {
    return this.runUi(
      "stopTracing",
      relativePath,
      "Use a workspace-relative .zip path and call ui.startTracing first.",
      async () => {
        if (!/\.zip$/i.test(relativePath)) {
          throw new QakitError({
            code: "SECURITY_ERROR",
            message: `Invalid trace path "${relativePath}": file must end with .zip.`,
            hint: 'Use a path like "artifacts/trace.zip".',
          });
        }
        const safePath = resolveSafePath(this.workspaceRoot, relativePath);
        await fs.mkdir(path.dirname(safePath), { recursive: true });
        await this.context.tracing.stop({ path: safePath });
        return safePath;
      },
    );
  }
}
