import type { FrameLocator, Locator, Page } from "playwright";
import { z } from "zod";
import { QakitError } from "../errors.js";

/**
 * Full Playwright ARIA roles supported by `page.getByRole()`.
 */
export type AriaRole = Parameters<Page["getByRole"]>[0];

export interface LocatorDescriptor {
  readonly by:
    | "role"
    | "text"
    | "label"
    | "placeholder"
    | "altText"
    | "title"
    | "testId"
    | "css"
    | "xpath"
    | "locator"
    | "accessibilityId"
    | "id"
    | "className"
    | "androidUiAutomator"
    | "iosPredicate"
    | "iosClassChain"
    | "image";
  readonly value: string;
  /** Role-specific accessible name filter (for `by: "role"`). */
  readonly name?: string;
  readonly exact?: boolean;
  readonly checked?: boolean;
  readonly disabled?: boolean;
  readonly expanded?: boolean;
  readonly includeHidden?: boolean;
  readonly level?: number;
  readonly pressed?: boolean;
  readonly selected?: boolean;
  /** Optional iframe selector(s) to enter via `frameLocator` before locating. */
  readonly frame?: string | string[];
  /** Playwright `locator.filter()` options. */
  readonly hasText?: string;
  readonly hasNotText?: string;
  readonly has?: LocatorInput;
  readonly hasNot?: LocatorInput;
  /** Index selection (`first`, `last`, or 0-based index). */
  readonly nth?: "first" | "last" | number;
  /** Chained child locator scoped inside this locator. */
  readonly chain?: LocatorDescriptor;
}

export type LocatorInput = string | LocatorDescriptor;

const BaseLocatorDescriptorSchema = z.object({
  by: z.enum([
    "role",
    "text",
    "label",
    "placeholder",
    "altText",
    "title",
    "testId",
    "css",
    "xpath",
    "locator",
    "accessibilityId",
    "id",
    "className",
    "androidUiAutomator",
    "iosPredicate",
    "iosClassChain",
    "image",
  ]),
  value: z.string().min(1),
  name: z.string().optional(),
  exact: z.boolean().optional(),
  checked: z.boolean().optional(),
  disabled: z.boolean().optional(),
  expanded: z.boolean().optional(),
  includeHidden: z.boolean().optional(),
  level: z.number().int().min(1).max(6).optional(),
  pressed: z.boolean().optional(),
  selected: z.boolean().optional(),
  frame: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]).optional(),
  hasText: z.string().optional(),
  hasNotText: z.string().optional(),
  nth: z.union([z.literal("first"), z.literal("last"), z.number().int().nonnegative()]).optional(),
});

export const LocatorDescriptorSchema: z.ZodType<LocatorDescriptor> =
  BaseLocatorDescriptorSchema.extend({
    has: z.lazy(() => LocatorInputSchema).optional(),
    hasNot: z.lazy(() => LocatorInputSchema).optional(),
    chain: z.lazy(() => LocatorDescriptorSchema).optional(),
  });

/**
 * Accepts either a plain Playwright selector string (`#btn`, `role=button[name="Save"]`)
 * or a structured `LocatorDescriptor` object covering all Playwright locator APIs.
 */
export const LocatorInputSchema: z.ZodType<LocatorInput> = z.union([
  z.string().min(1),
  LocatorDescriptorSchema,
]);

/**
 * Fluent Builder for authoring type-safe Playwright locators in App-scoped Actions
 * or serializing cleanly into YAML / MCP / Studio.
 */
export class LocatorBuilder {
  private descriptor: LocatorDescriptor;

  private constructor(descriptor: LocatorDescriptor) {
    this.descriptor = descriptor;
  }

  static byRole(
    role: AriaRole,
    options?: Pick<
      LocatorDescriptor,
      | "name"
      | "exact"
      | "checked"
      | "disabled"
      | "expanded"
      | "includeHidden"
      | "level"
      | "pressed"
      | "selected"
    >,
  ): LocatorBuilder {
    return new LocatorBuilder({ by: "role", value: role, ...options });
  }

  static byAccessibilityId(value: string): LocatorBuilder {
    return new LocatorBuilder({ by: "accessibilityId", value });
  }

  static byId(value: string): LocatorBuilder {
    return new LocatorBuilder({ by: "id", value });
  }

  static byClassName(value: string): LocatorBuilder {
    return new LocatorBuilder({ by: "className", value });
  }

  static byAndroidUiAutomator(value: string): LocatorBuilder {
    return new LocatorBuilder({ by: "androidUiAutomator", value });
  }

  static byIosPredicate(value: string): LocatorBuilder {
    return new LocatorBuilder({ by: "iosPredicate", value });
  }

  static byText(text: string, options?: { exact?: boolean }): LocatorBuilder {
    return new LocatorBuilder({ by: "text", value: text, exact: options?.exact });
  }

  static byLabel(label: string, options?: { exact?: boolean }): LocatorBuilder {
    return new LocatorBuilder({ by: "label", value: label, exact: options?.exact });
  }

  static byPlaceholder(placeholder: string, options?: { exact?: boolean }): LocatorBuilder {
    return new LocatorBuilder({ by: "placeholder", value: placeholder, exact: options?.exact });
  }

  static byAltText(altText: string, options?: { exact?: boolean }): LocatorBuilder {
    return new LocatorBuilder({ by: "altText", value: altText, exact: options?.exact });
  }

  static byTitle(title: string, options?: { exact?: boolean }): LocatorBuilder {
    return new LocatorBuilder({ by: "title", value: title, exact: options?.exact });
  }

  static byTestId(testId: string): LocatorBuilder {
    return new LocatorBuilder({ by: "testId", value: testId });
  }

  static byCss(selector: string): LocatorBuilder {
    return new LocatorBuilder({ by: "css", value: selector });
  }

  static byXpath(xpath: string): LocatorBuilder {
    return new LocatorBuilder({ by: "xpath", value: xpath });
  }

  static locator(selector: string): LocatorBuilder {
    return new LocatorBuilder({ by: "locator", value: selector });
  }

  inFrame(frameSelector: string | string[]): LocatorBuilder {
    return new LocatorBuilder({ ...this.descriptor, frame: frameSelector });
  }

  filter(options: {
    hasText?: string;
    hasNotText?: string;
    has?: LocatorInput | LocatorBuilder;
    hasNot?: LocatorInput | LocatorBuilder;
  }): LocatorBuilder {
    return new LocatorBuilder({
      ...this.descriptor,
      hasText: options.hasText ?? this.descriptor.hasText,
      hasNotText: options.hasNotText ?? this.descriptor.hasNotText,
      has:
        options.has instanceof LocatorBuilder
          ? options.has.build()
          : (options.has ?? this.descriptor.has),
      hasNot:
        options.hasNot instanceof LocatorBuilder
          ? options.hasNot.build()
          : (options.hasNot ?? this.descriptor.hasNot),
    });
  }

  nth(index: "first" | "last" | number): LocatorBuilder {
    return new LocatorBuilder({ ...this.descriptor, nth: index });
  }

  first(): LocatorBuilder {
    return this.nth("first");
  }

  last(): LocatorBuilder {
    return this.nth("last");
  }

  chain(child: LocatorDescriptor | LocatorBuilder): LocatorBuilder {
    const childDesc = child instanceof LocatorBuilder ? child.build() : child;
    return new LocatorBuilder({ ...this.descriptor, chain: childDesc });
  }

  build(): LocatorDescriptor {
    return this.descriptor;
  }

  resolve(page: Page, options?: { defaultFirst?: boolean }): Locator {
    return resolvePlaywrightLocator(page, this.descriptor, options);
  }
}

type LocatorScope = Page | FrameLocator | Locator;

function createBaseLocator(scope: LocatorScope, desc: LocatorDescriptor): Locator {
  switch (desc.by) {
    case "role":
      return scope.getByRole(desc.value as AriaRole, {
        name: desc.name,
        exact: desc.exact,
        checked: desc.checked,
        disabled: desc.disabled,
        expanded: desc.expanded,
        includeHidden: desc.includeHidden,
        level: desc.level,
        pressed: desc.pressed,
        selected: desc.selected,
      });
    case "text":
      return scope.getByText(desc.value, { exact: desc.exact });
    case "label":
      return scope.getByLabel(desc.value, { exact: desc.exact });
    case "placeholder":
      return scope.getByPlaceholder(desc.value, { exact: desc.exact });
    case "altText":
      return scope.getByAltText(desc.value, { exact: desc.exact });
    case "title":
      return scope.getByTitle(desc.value, { exact: desc.exact });
    case "testId":
      return scope.getByTestId(desc.value);
    case "css":
      return scope.locator(desc.value.startsWith("css=") ? desc.value : `css=${desc.value}`);
    case "xpath":
      return scope.locator(desc.value.startsWith("xpath=") ? desc.value : `xpath=${desc.value}`);
    case "locator":
      return scope.locator(desc.value);
    default:
      throw new QakitError({
        code: "VALIDATION_ERROR",
        message: `Locator strategy "${desc.by}" is only supported on Mobile (Appium 2) targets, not Playwright Web UI.`,
        hint: "Use role, label, placeholder, testId, text, css, or xpath for Playwright Web UI.",
      });
  }
}

function resolveInputInScope(
  frameScope: Page | FrameLocator,
  input: LocatorInput,
  options: { defaultFirst?: boolean } = {},
): Locator {
  if (typeof input === "string") {
    if (!input.trim()) {
      throw new QakitError({
        code: "VALIDATION_ERROR",
        message: "Locator selector string cannot be empty.",
        hint: 'Provide a non-empty Playwright selector (e.g. "#submit") or a LocatorDescriptor object.',
      });
    }
    const loc = frameScope.locator(input);
    return options.defaultFirst ? loc.first() : loc;
  }

  const loc = resolveDescriptor(frameScope, frameScope, input);
  return options.defaultFirst && !hasTerminalNth(input) ? loc.first() : loc;
}

function hasTerminalNth(desc: LocatorDescriptor): boolean {
  let cursor: LocatorDescriptor = desc;
  while (cursor.chain) {
    cursor = cursor.chain;
  }
  return cursor.nth !== undefined;
}

function resolveDescriptor(
  frameScope: Page | FrameLocator,
  scope: LocatorScope,
  desc: LocatorDescriptor,
): Locator {
  let activeFrameScope: Page | FrameLocator = frameScope;
  let targetScope: LocatorScope = scope;

  if (desc.frame) {
    const frames = Array.isArray(desc.frame) ? desc.frame : [desc.frame];
    for (const frameSelector of frames) {
      targetScope = targetScope.frameLocator(frameSelector);
      activeFrameScope = targetScope as FrameLocator;
    }
  }

  let loc = createBaseLocator(targetScope, desc);

  if (desc.hasText !== undefined || desc.hasNotText !== undefined || desc.has || desc.hasNot) {
    loc = loc.filter({
      ...(desc.hasText !== undefined ? { hasText: desc.hasText } : {}),
      ...(desc.hasNotText !== undefined ? { hasNotText: desc.hasNotText } : {}),
      ...(desc.has
        ? { has: resolveInputInScope(activeFrameScope, desc.has, { defaultFirst: false }) }
        : {}),
      ...(desc.hasNot
        ? { hasNot: resolveInputInScope(activeFrameScope, desc.hasNot, { defaultFirst: false }) }
        : {}),
    });
  }

  if (desc.nth === "first") {
    loc = loc.first();
  } else if (desc.nth === "last") {
    loc = loc.last();
  } else if (typeof desc.nth === "number") {
    loc = loc.nth(desc.nth);
  }

  if (desc.chain) {
    loc = resolveDescriptor(activeFrameScope, loc, desc.chain);
  }

  return loc;
}

/**
 * Resolves any `LocatorInput` (raw selector string or structured `LocatorDescriptor`)
 * into a genuine Playwright `Locator`.
 */
export function resolvePlaywrightLocator(
  page: Page,
  input: LocatorInput,
  options: { defaultFirst?: boolean } = {},
): Locator {
  return resolveInputInScope(page, input, options);
}

function escapeXPathLiteral(value: string): string {
  if (!value.includes("'")) return `'${value}'`;
  if (!value.includes('"')) return `"${value}"`;
  const parts = value.split("'").map((part) => `'${part}'`);
  return `concat(${parts.join(', "\'", ')})`;
}

/**
 * Resolves any unified `LocatorInput` into a standard Appium 2 W3C WebDriver `{ using, value }` locator.
 */
export function resolveAppiumLocator(input: LocatorInput): { using: string; value: string } {
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) {
      throw new QakitError({
        code: "VALIDATION_ERROR",
        message: "Mobile locator selector string cannot be empty.",
        hint: 'Provide an accessibility ID (e.g. "~login-btn"), XPath, or a LocatorDescriptor object.',
      });
    }
    if (trimmed.startsWith("~")) {
      return { using: "accessibility id", value: trimmed.slice(1) };
    }
    if (trimmed.startsWith("//") || trimmed.startsWith("(//")) {
      return { using: "xpath", value: trimmed };
    }
    return { using: "accessibility id", value: trimmed };
  }

  if (!input.value.trim()) {
    throw new QakitError({
      code: "VALIDATION_ERROR",
      message: "Mobile locator value cannot be empty.",
      hint: "Provide a non-empty locator value.",
    });
  }

  switch (input.by) {
    case "accessibilityId":
    case "testId":
      return { using: "accessibility id", value: input.value };
    case "id":
      return { using: "id", value: input.value };
    case "xpath":
      return { using: "xpath", value: input.value };
    case "css":
      return { using: "css selector", value: input.value };
    case "className":
      return { using: "class name", value: input.value };
    case "androidUiAutomator":
      return { using: "-android uiautomator", value: input.value };
    case "iosPredicate":
      return { using: "-ios predicate string", value: input.value };
    case "iosClassChain":
      return { using: "-ios class chain", value: input.value };
    case "image":
      return { using: "-image", value: input.value };
    case "text": {
      const lit = escapeXPathLiteral(input.value);
      const expr = input.exact
        ? `//*[@text=${lit} or @label=${lit} or @name=${lit}]`
        : `//*[contains(@text,${lit}) or contains(@label,${lit}) or contains(@name,${lit})]`;
      return { using: "xpath", value: expr };
    }
    default:
      throw new QakitError({
        code: "VALIDATION_ERROR",
        message: `Locator strategy "${input.by}" is only supported on Web (Playwright), not Mobile (Appium 2).`,
        hint: "Use accessibilityId, testId, id, text, xpath, className, androidUiAutomator, or iosPredicate for Mobile.",
      });
  }
}

/**
 * Formats any `LocatorInput` into a concise, human-readable label for logs and errors.
 */
export function formatLocator(input: LocatorInput): string {
  if (typeof input === "string") return JSON.stringify(input);
  const parts: string[] = [`${input.by}(${JSON.stringify(input.value)})`];
  if (input.name) parts.push(`name=${JSON.stringify(input.name)}`);
  if (input.frame) parts.push(`frame=${JSON.stringify(input.frame)}`);
  if (input.hasText) parts.push(`hasText=${JSON.stringify(input.hasText)}`);
  if (input.nth !== undefined) parts.push(`nth=${String(input.nth)}`);
  if (input.chain) parts.push(`>> ${formatLocator(input.chain)}`);
  return parts.join(" ");
}
