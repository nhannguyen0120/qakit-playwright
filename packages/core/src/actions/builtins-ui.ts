import { z } from "zod";
import { LocatorInputSchema } from "../adapters/locator-builder.js";
import { defineAction } from "./define-action.js";
import { ClickOptionsSchema } from "./options/index.js";
import type { ActionContext, ActionDefinition } from "./types.js";

function requireUi(ctx: ActionContext) {
  if (!ctx.ui) {
    throw new Error(
      "Playwright UI adapter is not initialized. Hint: ensure a browser session is active for UI actions.",
    );
  }
  return ctx.ui;
}

/**
 * Built-in Playwright Global UI Actions covering Navigation, Interactions,
 * Queries, Web-First Assertions, Network Routing, Storage/Cookies, and Tracing.
 */
export function createUiGlobalActions(): ActionDefinition[] {
  return [
    // --- Navigation & Page ---
    defineAction({
      id: "ui.goto",
      scope: "global",
      description: "Navigate browser to a relative or absolute URL",
      inputSchema: z.object({
        url: z.string().min(1).describe("Relative path or full URL"),
        waitUntil: z.enum(["load", "domcontentloaded", "networkidle"]).optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).goto(input.url, input.waitUntil);
        return { url: requireUi(ctx).getUrl() };
      },
    }),
    defineAction({
      id: "ui.reload",
      scope: "global",
      description: "Reload the current page",
      inputSchema: z.object({}),
      async run(ctx) {
        await requireUi(ctx).reload();
        return { url: requireUi(ctx).getUrl() };
      },
    }),
    defineAction({
      id: "ui.goBack",
      scope: "global",
      description: "Navigate back in browser history",
      inputSchema: z.object({}),
      async run(ctx) {
        await requireUi(ctx).goBack();
        return { url: requireUi(ctx).getUrl() };
      },
    }),
    defineAction({
      id: "ui.goForward",
      scope: "global",
      description: "Navigate forward in browser history",
      inputSchema: z.object({}),
      async run(ctx) {
        await requireUi(ctx).goForward();
        return { url: requireUi(ctx).getUrl() };
      },
    }),
    defineAction({
      id: "ui.waitForUrl",
      scope: "global",
      description: "Wait until the page URL matches a URL or glob pattern",
      inputSchema: z.object({
        url: z.string().min(1).describe("Target URL or glob pattern"),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).waitForUrl(input.url, input.timeoutMs);
        return { url: requireUi(ctx).getUrl() };
      },
    }),
    defineAction({
      id: "ui.waitForLoadState",
      scope: "global",
      description: "Wait for a Playwright page load state",
      inputSchema: z.object({
        state: z.enum(["load", "domcontentloaded", "networkidle"]).optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).waitForLoadState(input.state);
        return { state: input.state ?? "load" };
      },
    }),
    defineAction({
      id: "ui.setViewport",
      scope: "global",
      description: "Resize the browser viewport",
      inputSchema: z.object({
        width: z.number().int().positive(),
        height: z.number().int().positive(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).setViewport(input.width, input.height);
        return { width: input.width, height: input.height };
      },
    }),
    defineAction({
      id: "ui.screenshot",
      scope: "global",
      description: "Capture a screenshot inside the workspace",
      inputSchema: z.object({
        path: z.string().min(1).describe("Workspace-relative PNG/JPEG path"),
        fullPage: z.boolean().optional(),
      }),
      async run(ctx, input) {
        const saved = await requireUi(ctx).screenshot(input.path, input.fullPage);
        return { path: saved };
      },
    }),

    // --- Interactions ---
    defineAction({
      id: "ui.click",
      scope: "global",
      description: "Click a UI element matching a Playwright locator",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        ...ClickOptionsSchema.shape,
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        const { selector, ...opts } = input;
        await requireUi(ctx).click(selector, opts);
        return { clicked: selector };
      },
    }),
    defineAction({
      id: "ui.dblclick",
      scope: "global",
      description: "Double-click a UI element",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        ...ClickOptionsSchema.shape,
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        const { selector, ...opts } = input;
        await requireUi(ctx).dblclick(selector, opts);
        return { dblclicked: selector };
      },
    }),
    defineAction({
      id: "ui.hover",
      scope: "global",
      description: "Hover the pointer over a UI element",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        modifiers: ClickOptionsSchema.shape.modifiers,
        position: ClickOptionsSchema.shape.position,
        force: ClickOptionsSchema.shape.force,
        trial: ClickOptionsSchema.shape.trial,
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        const { selector, ...opts } = input;
        await requireUi(ctx).hover(selector, opts);
        return { hovered: selector };
      },
    }),
    defineAction({
      id: "ui.fill",
      scope: "global",
      description: "Fill an input field matching a Playwright locator",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        value: z.string(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).fill(input.selector, input.value);
        return { filled: input.selector };
      },
    }),
    defineAction({
      id: "ui.type",
      scope: "global",
      description: "Type text sequentially into an input element",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        text: z.string(),
        delayMs: z.number().int().nonnegative().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).type(input.selector, input.text, input.delayMs);
        return { typed: input.selector };
      },
    }),
    defineAction({
      id: "ui.clear",
      scope: "global",
      description: "Clear an input field",
      inputSchema: z.object({ selector: LocatorInputSchema }),
      async run(ctx, input) {
        await requireUi(ctx).clear(input.selector);
        return { cleared: input.selector };
      },
    }),
    defineAction({
      id: "ui.press",
      scope: "global",
      description: "Press a keyboard key on an element (e.g. Enter, Escape, Tab)",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        key: z.string().min(1),
      }),
      async run(ctx, input) {
        await requireUi(ctx).press(input.selector, input.key);
        return { pressed: input.key };
      },
    }),
    defineAction({
      id: "ui.check",
      scope: "global",
      description: "Check a checkbox or radio input",
      inputSchema: z.object({ selector: LocatorInputSchema }),
      async run(ctx, input) {
        await requireUi(ctx).check(input.selector);
        return { checked: input.selector };
      },
    }),
    defineAction({
      id: "ui.uncheck",
      scope: "global",
      description: "Uncheck a checkbox input",
      inputSchema: z.object({ selector: LocatorInputSchema }),
      async run(ctx, input) {
        await requireUi(ctx).uncheck(input.selector);
        return { unchecked: input.selector };
      },
    }),
    defineAction({
      id: "ui.setChecked",
      scope: "global",
      description: "Set checked state of a checkbox or radio button",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        checked: z.boolean(),
      }),
      async run(ctx, input) {
        const ui = requireUi(ctx);
        if (ui.setChecked) {
          await ui.setChecked(input.selector, input.checked);
        } else if (input.checked) {
          await ui.check(input.selector);
        } else {
          await ui.uncheck(input.selector);
        }
        return { checked: input.checked };
      },
    }),
    defineAction({
      id: "ui.selectOption",
      scope: "global",
      description: "Select one or more options in a <select> element by value, label, or index",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        value: z.union([
          z.string(),
          z.array(z.string()),
          z.object({
            label: z.string().optional(),
            value: z.string().optional(),
            index: z.number().int().nonnegative().optional(),
          }),
          z.array(
            z.object({
              label: z.string().optional(),
              value: z.string().optional(),
              index: z.number().int().nonnegative().optional(),
            }),
          ),
        ]),
      }),
      async run(ctx, input) {
        const selected = await requireUi(ctx).selectOption(input.selector, input.value);
        return { selected };
      },
    }),
    defineAction({
      id: "ui.uploadFile",
      scope: "global",
      description: "Upload one or more workspace files into a file input",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        files: z.union([z.string().min(1), z.array(z.string().min(1)).min(1)]),
      }),
      async run(ctx, input) {
        await requireUi(ctx).uploadFile(input.selector, input.files);
        return { uploaded: input.files };
      },
    }),
    defineAction({
      id: "ui.dragAndDrop",
      scope: "global",
      description: "Drag a source element and drop it onto a target element",
      inputSchema: z.object({
        source: LocatorInputSchema,
        target: LocatorInputSchema,
      }),
      async run(ctx, input) {
        await requireUi(ctx).dragAndDrop(input.source, input.target);
        return { source: input.source, target: input.target };
      },
    }),
    defineAction({
      id: "ui.focus",
      scope: "global",
      description: "Focus a UI element",
      inputSchema: z.object({ selector: LocatorInputSchema }),
      async run(ctx, input) {
        await requireUi(ctx).focus(input.selector);
        return { focused: input.selector };
      },
    }),
    defineAction({
      id: "ui.scrollIntoView",
      scope: "global",
      description: "Scroll an element into view if needed",
      inputSchema: z.object({ selector: LocatorInputSchema }),
      async run(ctx, input) {
        await requireUi(ctx).scrollIntoView(input.selector);
        return { scrolled: input.selector };
      },
    }),

    // --- Queries & Waits ---
    defineAction({
      id: "ui.waitForSelector",
      scope: "global",
      description: "Wait for an element to reach a Playwright visibility/DOM state",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        state: z.enum(["attached", "detached", "visible", "hidden"]).optional(),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).waitForSelector(input.selector, input.state, input.timeoutMs);
        return { selector: input.selector, state: input.state ?? "visible" };
      },
    }),
    defineAction({
      id: "ui.getText",
      scope: "global",
      description: "Read visible text from a UI element",
      inputSchema: z.object({ selector: LocatorInputSchema }),
      async run(ctx, input) {
        return { text: await requireUi(ctx).getText(input.selector) };
      },
    }),
    defineAction({
      id: "ui.getAttribute",
      scope: "global",
      description: "Read an HTML attribute from a UI element",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        name: z.string().min(1),
      }),
      async run(ctx, input) {
        return { value: await requireUi(ctx).getAttribute(input.selector, input.name) };
      },
    }),
    defineAction({
      id: "ui.getInputValue",
      scope: "global",
      description: "Read the current value of an input/textarea/select element",
      inputSchema: z.object({ selector: LocatorInputSchema }),
      async run(ctx, input) {
        return { value: await requireUi(ctx).getInputValue(input.selector) };
      },
    }),

    // --- Playwright Web-First Assertions ---
    defineAction({
      id: "ui.assertVisible",
      scope: "global",
      description: "Assert that an element is visible (Playwright web-first auto-retry)",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).assertVisible(input.selector, input.timeoutMs);
        return { visible: input.selector };
      },
    }),
    defineAction({
      id: "ui.assertHidden",
      scope: "global",
      description: "Assert that an element is hidden or detached",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).assertHidden(input.selector, input.timeoutMs);
        return { hidden: input.selector };
      },
    }),
    defineAction({
      id: "ui.assertEnabled",
      scope: "global",
      description: "Assert that an element is enabled",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).assertEnabled(input.selector, input.timeoutMs);
        return { enabled: input.selector };
      },
    }),
    defineAction({
      id: "ui.assertDisabled",
      scope: "global",
      description: "Assert that an element is disabled",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).assertDisabled(input.selector, input.timeoutMs);
        return { disabled: input.selector };
      },
    }),
    defineAction({
      id: "ui.assertChecked",
      scope: "global",
      description: "Assert checkbox/radio checked state",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        checked: z.boolean().optional(),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).assertChecked(input.selector, input.checked, input.timeoutMs);
        return { checked: input.checked ?? true };
      },
    }),
    defineAction({
      id: "ui.assertText",
      scope: "global",
      description: "Assert that an element contains (or exactly matches) expected text",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        expected: z.string(),
        exact: z.boolean().optional(),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).assertText(
          input.selector,
          input.expected,
          input.exact,
          input.timeoutMs,
        );
        return { matched: input.expected };
      },
    }),
    defineAction({
      id: "ui.assertValue",
      scope: "global",
      description: "Assert an input element has the expected value",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        expected: z.string(),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).assertValue(input.selector, input.expected, input.timeoutMs);
        return { value: input.expected };
      },
    }),
    defineAction({
      id: "ui.assertAttribute",
      scope: "global",
      description: "Assert an element attribute matches expected value",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        name: z.string().min(1),
        expected: z.string(),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).assertAttribute(
          input.selector,
          input.name,
          input.expected,
          input.timeoutMs,
        );
        return { name: input.name, value: input.expected };
      },
    }),
    defineAction({
      id: "ui.assertCount",
      scope: "global",
      description: "Assert exact number of elements matching a locator",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        expected: z.number().int().nonnegative(),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).assertCount(input.selector, input.expected, input.timeoutMs);
        return { count: input.expected };
      },
    }),
    defineAction({
      id: "ui.assertUrl",
      scope: "global",
      description: "Assert the current page URL matches expected URL",
      inputSchema: z.object({
        expected: z.string().min(1),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).assertUrl(input.expected, input.timeoutMs);
        return { url: requireUi(ctx).getUrl() };
      },
    }),
    defineAction({
      id: "ui.assertTitle",
      scope: "global",
      description: "Assert the current page title matches expected title",
      inputSchema: z.object({
        expected: z.string(),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).assertTitle(input.expected, input.timeoutMs);
        return { title: input.expected };
      },
    }),

    defineAction({
      id: "ui.count",
      scope: "global",
      description: "Count elements matching a Playwright locator",
      inputSchema: z.object({ selector: LocatorInputSchema }),
      async run(ctx, input) {
        const count = await requireUi(ctx).count(input.selector);
        return { count };
      },
    }),
    defineAction({
      id: "ui.assertClass",
      scope: "global",
      description: "Assert element CSS class (toHaveClass)",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        expected: z.union([z.string(), z.array(z.string())]),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        const ui = requireUi(ctx);
        if (!ui.assertClass) throw new Error("Current UI adapter does not support ui.assertClass.");
        await ui.assertClass(input.selector, input.expected, input.timeoutMs);
        return { classMatched: input.expected };
      },
    }),
    defineAction({
      id: "ui.assertCss",
      scope: "global",
      description: "Assert element computed CSS property (toHaveCSS)",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        name: z.string().min(1),
        value: z.string(),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        const ui = requireUi(ctx);
        if (!ui.assertCss) throw new Error("Current UI adapter does not support ui.assertCss.");
        await ui.assertCss(input.selector, input.name, input.value, input.timeoutMs);
        return { cssMatched: `${input.name}: ${input.value}` };
      },
    }),
    defineAction({
      id: "ui.assertFocused",
      scope: "global",
      description: "Assert element currently has focus (toBeFocused)",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        const ui = requireUi(ctx);
        if (!ui.assertFocused) {
          throw new Error("Current UI adapter does not support ui.assertFocused.");
        }
        await ui.assertFocused(input.selector, input.timeoutMs);
        return { focused: true };
      },
    }),
    defineAction({
      id: "ui.assertInViewport",
      scope: "global",
      description: "Assert element intersects the viewport (toBeInViewport)",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        const ui = requireUi(ctx);
        if (!ui.assertInViewport) {
          throw new Error("Current UI adapter does not support ui.assertInViewport.");
        }
        await ui.assertInViewport(input.selector, input.timeoutMs);
        return { inViewport: true };
      },
    }),
    defineAction({
      id: "ui.locator",
      scope: "global",
      description:
        "Invoke an allowlisted Playwright Locator query or assertion (setChecked, count, allInnerTexts, boundingBox, toHaveClass, toHaveCSS, toMatchAriaSnapshot, ...)",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        method: z.enum([
          "setChecked",
          "count",
          "allInnerTexts",
          "allTextContents",
          "boundingBox",
          "isVisible",
          "isEnabled",
          "isChecked",
          "inputValue",
          "toHaveClass",
          "toHaveCSS",
          "toBeFocused",
          "toBeInViewport",
          "toMatchAriaSnapshot",
          "toHaveAccessibleName",
        ]),
        args: z
          .object({
            checked: z.boolean().optional(),
            expected: z.union([z.string(), z.array(z.string())]).optional(),
            name: z.string().optional(),
            value: z.string().optional(),
            timeoutMs: z.number().int().positive().optional(),
          })
          .optional(),
      }),
      async run(ctx, input) {
        const ui = requireUi(ctx);
        if (!ui.locatorCommand) {
          throw new Error("Current UI adapter does not support ui.locator.");
        }
        const a = input.args ?? {};
        if (input.method === "setChecked" && typeof a.checked !== "boolean") {
          throw new Error('ui.locator("setChecked") requires args.checked (boolean).');
        }
        if (input.method === "toHaveCSS" && (!a.name || a.value === undefined)) {
          throw new Error('ui.locator("toHaveCSS") requires args.name and args.value.');
        }
        if (input.method === "toHaveClass" && a.expected === undefined) {
          throw new Error('ui.locator("toHaveClass") requires args.expected.');
        }
        if (
          (input.method === "toMatchAriaSnapshot" || input.method === "toHaveAccessibleName") &&
          typeof a.expected !== "string"
        ) {
          throw new Error(`ui.locator("${input.method}") requires args.expected (string).`);
        }
        return await ui.locatorCommand(input.selector, input.method, input.args);
      },
    }),

    // --- Network Mocking, Storage, Cookies & Tracing ---
    defineAction({
      id: "ui.mockRoute",
      scope: "global",
      description:
        "Intercept and fulfill, abort, or modify matching network requests via Playwright page.route",
      inputSchema: z.object({
        urlPattern: z.string().min(1),
        mode: z.enum(["fulfill", "abort", "continue"]).default("fulfill"),
        status: z.number().int().optional(),
        contentType: z.string().optional(),
        headers: z.record(z.string(), z.string()).optional(),
        body: z.unknown().optional(),
        abortErrorCode: z.string().optional(),
        continueUrl: z.string().optional(),
        continueMethod: z.string().optional(),
        continueHeaders: z.record(z.string(), z.string()).optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).mockRoute(input.urlPattern, {
          mode: input.mode,
          status: input.status,
          contentType: input.contentType,
          headers: input.headers,
          body: input.body,
          abortErrorCode: input.abortErrorCode,
          continueUrl: input.continueUrl,
          continueMethod: input.continueMethod,
          continueHeaders: input.continueHeaders,
        });
        return { mocked: input.urlPattern, mode: input.mode };
      },
    }),
    defineAction({
      id: "ui.unmockRoute",
      scope: "global",
      description: "Remove a mocked network route",
      inputSchema: z.object({ urlPattern: z.string().min(1) }),
      async run(ctx, input) {
        await requireUi(ctx).unmockRoute(input.urlPattern);
        return { unmocked: input.urlPattern };
      },
    }),
    defineAction({
      id: "ui.setCookie",
      scope: "global",
      description: "Set a cookie in the Playwright BrowserContext",
      inputSchema: z.object({
        name: z.string().min(1),
        value: z.string(),
        url: z.string().optional(),
        domain: z.string().optional(),
        path: z.string().optional(),
        httpOnly: z.boolean().optional(),
        secure: z.boolean().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).setCookies([input]);
        return { cookie: input.name };
      },
    }),
    defineAction({
      id: "ui.clearCookies",
      scope: "global",
      description: "Clear all cookies in the Playwright BrowserContext",
      inputSchema: z.object({}),
      async run(ctx) {
        await requireUi(ctx).clearCookies();
        return { cleared: true };
      },
    }),
    defineAction({
      id: "ui.saveStorageState",
      scope: "global",
      description: "Save cookies and localStorage state to a workspace file",
      inputSchema: z.object({ path: z.string().min(1) }),
      async run(ctx, input) {
        const saved = await requireUi(ctx).saveStorageState(input.path);
        return { path: saved };
      },
    }),
    defineAction({
      id: "ui.handleDialog",
      scope: "global",
      description:
        "Register a handler to accept or dismiss the next browser alert/confirm/prompt dialog",
      inputSchema: z.object({
        action: z.enum(["accept", "dismiss"]),
        promptText: z.string().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).handleDialog(input.action, input.promptText);
        return { dialogAction: input.action };
      },
    }),
    defineAction({
      id: "ui.waitForPopup",
      scope: "global",
      description: "Click a trigger element and wait for a new popup tab via BrowserContext",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        timeoutMs: z.number().int().positive().optional(),
        keepOpen: z.boolean().optional().describe("Keep popup open and switch active page to it"),
      }),
      async run(ctx, input) {
        const ui = requireUi(ctx) as unknown as {
          waitForPopup(
            sel: typeof input.selector,
            timeoutMs?: number,
            keepOpen?: boolean,
          ): Promise<unknown>;
        };
        return ui.waitForPopup(input.selector, input.timeoutMs, input.keepOpen);
      },
    }),
    defineAction({
      id: "ui.listTabs",
      scope: "global",
      description: "List all open browser tabs/pages in the current BrowserContext",
      inputSchema: z.object({}),
      async run(ctx) {
        const ui = requireUi(ctx);
        const pages = ui.context.pages();
        return pages.map((p, index) => ({
          index,
          url: p.url(),
          active: p === ui.page,
        }));
      },
    }),
    defineAction({
      id: "ui.switchTab",
      scope: "global",
      description: "Switch the active Playwright Page by tab index or URL substring",
      inputSchema: z.object({
        index: z.number().int().min(0).optional(),
        urlContains: z.string().min(1).optional(),
      }),
      async run(ctx, input) {
        const ui = requireUi(ctx) as unknown as {
          page: import("playwright").Page;
          context: import("playwright").BrowserContext;
        };
        const pages = ui.context.pages();
        const target =
          input.index !== undefined
            ? pages[input.index]
            : input.urlContains
              ? pages.find((p) => p.url().includes(input.urlContains!))
              : undefined;
        if (!target) {
          throw new Error("Target browser tab not found. Call ui.listTabs to inspect open tabs.");
        }
        await target.bringToFront().catch(() => {});
        ui.page = target;
        return { index: pages.indexOf(target), url: target.url() };
      },
    }),
    defineAction({
      id: "ui.closeTab",
      scope: "global",
      description:
        "Close a browser tab by index (or active tab) and switch focus to the previous tab",
      inputSchema: z.object({
        index: z.number().int().min(0).optional(),
      }),
      async run(ctx, input) {
        const ui = requireUi(ctx) as unknown as {
          page: import("playwright").Page;
          context: import("playwright").BrowserContext;
        };
        const pages = ui.context.pages();
        if (pages.length <= 1) {
          throw new Error("Cannot close the last remaining browser tab.");
        }
        const target = input.index !== undefined ? pages[input.index] : ui.page;
        if (!target) {
          throw new Error(`Tab index ${input.index} does not exist.`);
        }
        await target.close();
        const remaining = ui.context.pages();
        ui.page = remaining[remaining.length - 1]!;
        return { remainingCount: remaining.length, activeUrl: ui.page.url() };
      },
    }),
    defineAction({
      id: "ui.waitForResponse",
      scope: "global",
      description: "Wait for a matching network HTTP response triggered by UI activity",
      inputSchema: z.object({
        urlContains: z.string().min(1),
        status: z.number().int().optional(),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        const ui = requireUi(ctx);
        const res = await ui.page.waitForResponse(
          (r) =>
            r.url().includes(input.urlContains) &&
            (input.status === undefined || r.status() === input.status),
          { timeout: input.timeoutMs ?? 10_000 },
        );
        let body: unknown;
        try {
          body = await res.json();
        } catch {
          body = await res.text().catch(() => undefined);
        }
        return { url: res.url(), status: res.status(), body };
      },
    }),
    defineAction({
      id: "ui.pagePress",
      scope: "global",
      description: "Press a keyboard key at the page level (e.g. Escape, Enter, Tab)",
      inputSchema: z.object({ key: z.string().min(1) }),
      async run(ctx, input) {
        await requireUi(ctx).page.keyboard.press(input.key);
        return { pressed: input.key };
      },
    }),
    defineAction({
      id: "ui.setStorage",
      scope: "global",
      description: "Set a key/value pair in localStorage or sessionStorage",
      inputSchema: z.object({
        storage: z.enum(["local", "session"]).optional().default("local"),
        key: z.string().min(1),
        value: z.string(),
      }),
      async run(ctx, input) {
        const kind = input.storage ?? "local";
        await requireUi(ctx).page.evaluate(
          ({ kind: k, key, value }) => {
            const store = k === "session" ? window.sessionStorage : window.localStorage;
            store.setItem(key, value);
          },
          { kind, key: input.key, value: input.value },
        );
        return { storage: kind, key: input.key };
      },
    }),
    defineAction({
      id: "ui.getStorage",
      scope: "global",
      description: "Read a key from localStorage or sessionStorage",
      inputSchema: z.object({
        storage: z.enum(["local", "session"]).optional().default("local"),
        key: z.string().min(1),
      }),
      async run(ctx, input) {
        const kind = input.storage ?? "local";
        const value = await requireUi(ctx).page.evaluate(
          ({ kind: k, key }) => {
            const store = k === "session" ? window.sessionStorage : window.localStorage;
            return store.getItem(key);
          },
          { kind, key: input.key },
        );
        return { storage: kind, key: input.key, value };
      },
    }),
    defineAction({
      id: "ui.downloadFile",
      scope: "global",
      description: "Click a trigger element and save the downloaded file inside the workspace",
      inputSchema: z.object({
        selector: LocatorInputSchema,
        savePath: z.string().min(1).describe("Workspace-relative destination path"),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        return requireUi(ctx).downloadFile(input.selector, input.savePath, input.timeoutMs);
      },
    }),
    defineAction({
      id: "ui.startTracing",
      scope: "global",
      description: "Start Playwright tracing on the current BrowserContext",
      inputSchema: z.object({
        screenshots: z.boolean().optional(),
        snapshots: z.boolean().optional(),
      }),
      async run(ctx, input) {
        await requireUi(ctx).startTracing(input);
        return { tracing: "started" };
      },
    }),
    defineAction({
      id: "ui.stopTracing",
      scope: "global",
      description: "Stop Playwright tracing and save trace zip inside the workspace",
      inputSchema: z.object({ path: z.string().min(1) }),
      async run(ctx, input) {
        const saved = await requireUi(ctx).stopTracing(input.path);
        return { path: saved };
      },
    }),
  ];
}
