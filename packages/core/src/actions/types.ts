import type { BrowserContext, Locator, Page } from "playwright";
import type { z } from "zod";
import type { LocatorInput } from "../adapters/locator-builder.js";
import type { QakitLogger } from "../logger.js";

export interface ApiResponseSnapshot {
  status: number;
  headers: Record<string, string>;
  body: unknown;
  rawText: string;
}

export interface ApiRequestOptions {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD";
  url: string;
  headers?: Record<string, string>;
  params?: Record<string, string | number | boolean>;
  body?: unknown;
  form?: Record<string, string | number | boolean>;
  timeoutMs?: number;
  maxRedirects?: number;
}

export interface ApiAdapter {
  request(options: ApiRequestOptions): Promise<ApiResponseSnapshot>;
  getLastResponse(): ApiResponseSnapshot | undefined;
  dispose(): Promise<void>;
}

export interface DbAdapter {
  queryOne(sql: string, params?: unknown[]): Promise<Record<string, unknown> | undefined>;
  queryAll(sql: string, params?: unknown[]): Promise<Record<string, unknown>[]>;
  close(): Promise<void>;
}

export interface CookieInput {
  name: string;
  value: string;
  url?: string;
  domain?: string;
  path?: string;
  httpOnly?: boolean;
  secure?: boolean;
}

export interface MockRouteResponse {
  status?: number;
  contentType?: string;
  headers?: Record<string, string>;
  body?: unknown;
}

export interface UiAdapter {
  readonly page: Page;
  readonly context: BrowserContext;

  /** Resolves any Playwright LocatorInput (string or structured LocatorDescriptor). */
  locate(input: LocatorInput, options?: { defaultFirst?: boolean }): Locator;

  // Navigation & Page
  goto(url: string, waitUntil?: "load" | "domcontentloaded" | "networkidle"): Promise<void>;
  reload(): Promise<void>;
  goBack(): Promise<void>;
  goForward(): Promise<void>;
  waitForUrl(urlPattern: string, timeoutMs?: number): Promise<void>;
  waitForLoadState(state?: "load" | "domcontentloaded" | "networkidle"): Promise<void>;
  getUrl(): string;
  getTitle(): Promise<string>;
  setViewport(width: number, height: number): Promise<void>;
  screenshot(relativePath: string, fullPage?: boolean): Promise<string>;

  // Interactions
  click(
    selector: LocatorInput,
    options?: { button?: "left" | "right" | "middle"; force?: boolean },
  ): Promise<void>;
  dblclick(selector: LocatorInput): Promise<void>;
  hover(selector: LocatorInput): Promise<void>;
  fill(selector: LocatorInput, value: string): Promise<void>;
  type(selector: LocatorInput, text: string, delayMs?: number): Promise<void>;
  clear(selector: LocatorInput): Promise<void>;
  press(selector: LocatorInput, key: string): Promise<void>;
  check(selector: LocatorInput): Promise<void>;
  uncheck(selector: LocatorInput): Promise<void>;
  selectOption(selector: LocatorInput, value: string | string[]): Promise<string[]>;
  uploadFile(selector: LocatorInput, files: string | string[]): Promise<void>;
  dragAndDrop(sourceSelector: LocatorInput, targetSelector: LocatorInput): Promise<void>;
  focus(selector: LocatorInput): Promise<void>;
  scrollIntoView(selector: LocatorInput): Promise<void>;

  // Queries & Waits
  waitForSelector(
    selector: LocatorInput,
    state?: "attached" | "detached" | "visible" | "hidden",
    timeoutMs?: number,
  ): Promise<void>;
  getText(selector: LocatorInput): Promise<string>;
  getAttribute(selector: LocatorInput, name: string): Promise<string | null>;
  getInputValue(selector: LocatorInput): Promise<string>;
  count(selector: LocatorInput): Promise<number>;

  // Playwright Web-First Assertions
  assertVisible(selector: LocatorInput, timeoutMs?: number): Promise<void>;
  assertHidden(selector: LocatorInput, timeoutMs?: number): Promise<void>;
  assertEnabled(selector: LocatorInput, timeoutMs?: number): Promise<void>;
  assertDisabled(selector: LocatorInput, timeoutMs?: number): Promise<void>;
  assertChecked(selector: LocatorInput, checked?: boolean, timeoutMs?: number): Promise<void>;
  assertText(
    selector: LocatorInput,
    expected: string,
    exact?: boolean,
    timeoutMs?: number,
  ): Promise<void>;
  assertValue(selector: LocatorInput, expected: string, timeoutMs?: number): Promise<void>;
  assertAttribute(
    selector: LocatorInput,
    name: string,
    expected: string,
    timeoutMs?: number,
  ): Promise<void>;
  assertCount(selector: LocatorInput, expected: number, timeoutMs?: number): Promise<void>;
  assertUrl(expected: string, timeoutMs?: number): Promise<void>;
  assertTitle(expected: string, timeoutMs?: number): Promise<void>;

  // Network Mocking, Cookies, Storage, Dialogs, Popups, Downloads & Tracing
  mockRoute(urlPattern: string, response: MockRouteResponse): Promise<void>;
  unmockRoute(urlPattern: string): Promise<void>;
  setCookies(cookies: CookieInput[]): Promise<void>;
  clearCookies(): Promise<void>;
  saveStorageState(relativePath: string): Promise<string>;
  handleDialog(action: "accept" | "dismiss", promptText?: string): Promise<void>;
  waitForPopup(
    triggerSelector: LocatorInput,
    timeoutMs?: number,
  ): Promise<{ url: string; title: string }>;
  downloadFile(
    triggerSelector: LocatorInput,
    saveRelativePath: string,
    timeoutMs?: number,
  ): Promise<{ path: string; suggestedFilename: string }>;
  startTracing(options?: { screenshots?: boolean; snapshots?: boolean }): Promise<void>;
  stopTracing(relativePath: string): Promise<string>;
}

export interface ActionContext {
  readonly appId: string;
  readonly baseUrl: string;
  readonly workerId: string;
  readonly sessionId: string;
  readonly logger: QakitLogger;
  readonly ui?: UiAdapter;
  readonly api: ApiAdapter;
  readonly db?: DbAdapter;
  readonly data: Record<string, unknown>;
  readonly vars: Record<string, unknown>;
  /** Allows app-scoped actions to invoke global/other actions cleanly. */
  invoke(actionId: string, rawInput?: Record<string, unknown>): Promise<unknown>;
}

export type CapabilityId = "ui" | "api" | "db" | "mobile" | "perf" | "security" | "domain";

export type ActionRiskLevel = "safe" | "active";

export interface ActionDefinition<TInputSchema extends z.ZodType = z.ZodType, TOutput = unknown> {
  readonly id: string;
  readonly scope: "global" | (string & {});
  readonly description: string;
  readonly capability?: CapabilityId;
  readonly label?: string;
  readonly riskLevel?: ActionRiskLevel;
  readonly presets?: Readonly<Record<string, Record<string, unknown>>>;
  readonly inputSchema: TInputSchema;
  run(ctx: ActionContext, input: z.infer<TInputSchema>): Promise<TOutput>;
}

export interface ActionSchemaMetadata {
  readonly id: string;
  readonly scope: string;
  readonly capability: CapabilityId;
  readonly label: string;
  readonly riskLevel: ActionRiskLevel;
  readonly description: string;
  readonly presets?: Readonly<Record<string, Record<string, unknown>>>;
  readonly defaultWith?: Readonly<Record<string, unknown>>;
  readonly jsonSchema: Record<string, unknown>;
}

export interface QakitPlugin {
  readonly id: string;
  readonly capability: CapabilityId;
  readonly version: string;
  readonly actions: readonly ActionDefinition[];
}

export interface DomainPack {
  readonly domain: string;
  readonly appId?: string;
  readonly description?: string;
  readonly capabilities?: readonly CapabilityId[];
  readonly defaultWith?: Readonly<Record<string, Record<string, unknown>>>;
  readonly presets?: Readonly<Record<string, Record<string, Record<string, unknown>>>>;
  readonly actions?: readonly ActionDefinition[];
}
