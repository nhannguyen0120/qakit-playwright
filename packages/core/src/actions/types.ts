import type { BrowserContext, Locator, Page } from "playwright";
import type { z } from "zod";
import type { LocatorInput } from "../adapters/locator-builder.js";
import type { ResolvedLimits } from "../limits.js";
import type { QakitLogger } from "../logger.js";

export interface ApiResponseSnapshot {
  status: number;
  headers: Record<string, string>;
  body: unknown;
  rawText: string;
}

export interface ApiClientCertConfig {
  origin: string;
  certPath?: string;
  keyPath?: string;
  pfxPath?: string;
  passphrase?: string;
}

export interface ApiRequestOptions {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
  url: string;
  headers?: Record<string, string>;
  params?: Record<string, string | number | boolean>;
  body?: unknown;
  form?: Record<string, string | number | boolean>;
  multipart?: Record<
    string,
    string | number | boolean | { name: string; mimeType: string; buffer: Buffer }
  >;
  timeoutMs?: number;
  maxRedirects?: number;
  failOnStatusCode?: boolean;
  ignoreHTTPSErrors?: boolean;
  clientCertificates?: ApiClientCertConfig[];
}

export interface ApiAdapter {
  request(options: ApiRequestOptions): Promise<ApiResponseSnapshot>;
  getLastResponse(): ApiResponseSnapshot | undefined;
  dispose(): Promise<void>;
}

export type DbDialect =
  | "sqlite"
  | "postgres"
  | "mysql"
  | "mariadb"
  | "mssql"
  | "oracle"
  | "mongodb";

export interface DbColumnInfo {
  readonly name: string;
  readonly type: string;
  readonly nullable?: boolean;
}

export interface DbAdapter {
  readonly dialect?: DbDialect;
  readonly maxRows?: number;
  queryOne(
    sql: string,
    params?: unknown[] | Record<string, unknown>,
    opts?: { readonly timeoutMs?: number; readonly maxRows?: number },
  ): Promise<Record<string, unknown> | undefined>;
  queryAll(
    sql: string,
    params?: unknown[] | Record<string, unknown>,
    opts?: { readonly timeoutMs?: number; readonly maxRows?: number },
  ): Promise<Record<string, unknown>[]>;
  listTables?(): Promise<string[]>;
  describeTable?(table: string): Promise<DbColumnInfo[]>;
  listIndexes?(table: string): Promise<Record<string, unknown>[]>;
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
  mode?: "fulfill" | "abort" | "continue";
  status?: number;
  contentType?: string;
  headers?: Record<string, string>;
  body?: unknown;
  abortErrorCode?: string;
  continueUrl?: string;
  continueMethod?: string;
  continueHeaders?: Record<string, string>;
}

export interface UiClickOptions {
  button?: "left" | "right" | "middle";
  modifiers?: Array<"Alt" | "Control" | "Meta" | "Shift" | "ControlOrMeta">;
  position?: { x: number; y: number };
  clickCount?: number;
  delayMs?: number;
  force?: boolean;
  trial?: boolean;
  timeoutMs?: number;
}

export type UiSelectOptionValue =
  | string
  | string[]
  | { label?: string; value?: string; index?: number }
  | Array<{ label?: string; value?: string; index?: number }>;

export type UiLocatorCommandMethod =
  | "setChecked"
  | "count"
  | "allInnerTexts"
  | "allTextContents"
  | "boundingBox"
  | "isVisible"
  | "isEnabled"
  | "isChecked"
  | "inputValue"
  | "toHaveClass"
  | "toHaveCSS"
  | "toBeFocused"
  | "toBeInViewport"
  | "toMatchAriaSnapshot"
  | "toHaveAccessibleName";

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
  click(selector: LocatorInput, options?: UiClickOptions): Promise<void>;
  dblclick(selector: LocatorInput, options?: UiClickOptions): Promise<void>;
  hover(
    selector: LocatorInput,
    options?: Omit<UiClickOptions, "button" | "clickCount" | "delayMs">,
  ): Promise<void>;
  fill(selector: LocatorInput, value: string): Promise<void>;
  type(selector: LocatorInput, text: string, delayMs?: number): Promise<void>;
  clear(selector: LocatorInput): Promise<void>;
  press(selector: LocatorInput, key: string): Promise<void>;
  check(selector: LocatorInput): Promise<void>;
  uncheck(selector: LocatorInput): Promise<void>;
  setChecked?(selector: LocatorInput, checked: boolean): Promise<void>;
  selectOption(selector: LocatorInput, value: UiSelectOptionValue): Promise<string[]>;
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
  assertClass?(
    selector: LocatorInput,
    expected: string | string[],
    timeoutMs?: number,
  ): Promise<void>;
  assertCss?(
    selector: LocatorInput,
    name: string,
    value: string,
    timeoutMs?: number,
  ): Promise<void>;
  assertFocused?(selector: LocatorInput, timeoutMs?: number): Promise<void>;
  assertInViewport?(selector: LocatorInput, timeoutMs?: number): Promise<void>;
  locatorCommand?(
    selector: LocatorInput,
    method: UiLocatorCommandMethod,
    args?: Record<string, unknown>,
  ): Promise<unknown>;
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

export type SecuritySeverity = "critical" | "high" | "medium" | "low" | "info";

export interface SecurityFinding {
  readonly ruleId: string;
  readonly severity: SecuritySeverity;
  readonly title: string;
  readonly target: string;
  readonly detail?: string;
  readonly remediation?: string;
}

export type StepReportKind = "perf" | "security" | "mobile" | "db" | "web";

export interface StepReportPayload {
  readonly kind: StepReportKind;
  readonly summary: string;
  readonly metrics?: Readonly<Record<string, number | string | boolean>>;
  readonly findings?: readonly SecurityFinding[];
  readonly artifacts?: readonly {
    readonly name: string;
    readonly path: string;
    readonly contentType: string;
  }[];
}

export interface ActionContext {
  readonly appId: string;
  readonly baseUrl: string;
  readonly workspaceRoot?: string;
  readonly workerId: string;
  readonly sessionId: string;
  readonly logger: QakitLogger;
  readonly ui?: UiAdapter;
  readonly api: ApiAdapter;
  readonly db?: DbAdapter;
  readonly data: Record<string, unknown>;
  readonly vars: Record<string, unknown>;
  /** Effective safety limits (defaults unless overridden in qakit.config.ts and allowed for origin). */
  readonly limits?: ResolvedLimits;
  /** Allows app-scoped actions to invoke global/other actions cleanly. */
  invoke(actionId: string, rawInput?: Record<string, unknown>): Promise<unknown>;
  /** Persist a PNG screenshot into run artifacts and link it to the active step. */
  attachScreenshot?(name: string, pngBuffer: Buffer): Promise<string>;
  /** Persist an auxiliary artifact (JSON, SARIF, HTML, text) into run artifacts. */
  attachArtifact?(name: string, content: string | Buffer, contentType?: string): Promise<string>;
  /** Attach structured domain telemetry (Perf, Security, Mobile, DB) to the active step report. */
  setStepReport?(report: StepReportPayload): void;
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
