import { describe, expect, it } from "vitest";
import { z } from "zod";
import { defineAction } from "../src/actions/define-action.js";
import { ActionRegistry } from "../src/actions/registry.js";

describe("ActionRegistry & defineAction", () => {
  const globalClick = defineAction({
    id: "ui.click",
    scope: "global",
    description: "Click a UI element",
    inputSchema: z.object({
      selector: z.string().describe("Playwright selector or role"),
    }),
    async run() {
      return { clicked: true };
    },
  });

  const storefrontLogin = defineAction({
    id: "storefront.login",
    scope: "storefront",
    description: "Sign in to storefront app",
    inputSchema: z.object({
      email: z.string().email(),
      password: z.string().min(1),
    }),
    async run(_ctx, input) {
      return { loggedInAs: input.email };
    },
  });

  const adminApprove = defineAction({
    id: "admin.approveOrder",
    scope: "admin",
    description: "Approve an order in admin portal",
    inputSchema: z.object({
      orderId: z.string(),
    }),
    async run(_ctx, input) {
      return { approved: input.orderId };
    },
  });

  it("isolates actions strictly by app scope (global + selected app only)", () => {
    const registry = new ActionRegistry();
    registry.registerMany([globalClick, storefrontLogin, adminApprove]);

    const storefrontIds = registry.getForApp("storefront").map((a) => a.id);
    expect(storefrontIds).toEqual(["ui.click", "storefront.login"]);
    expect(storefrontIds).not.toContain("admin.approveOrder");

    const adminIds = registry.getForApp("admin").map((a) => a.id);
    expect(adminIds).toEqual(["ui.click", "admin.approveOrder"]);
    expect(adminIds).not.toContain("storefront.login");
  });

  it("rejects resolving an action that belongs to another app", () => {
    const registry = new ActionRegistry();
    registry.registerMany([globalClick, storefrontLogin, adminApprove]);

    expect(() => registry.resolve("storefront", "admin.approveOrder")).toThrow(
      /not available for app "storefront"/i,
    );
  });

  it("rejects duplicate action IDs", () => {
    const registry = new ActionRegistry();
    registry.register(globalClick);
    expect(() => registry.register(globalClick)).toThrow(/already registered/i);
  });

  it("exports JSON Schema metadata for Studio and MCP discovery", () => {
    const registry = new ActionRegistry();
    registry.registerMany([globalClick, storefrontLogin]);

    const schemas = registry.listSchemasForApp("storefront");
    expect(schemas).toHaveLength(2);
    const loginMeta = schemas.find((s) => s.id === "storefront.login");
    expect(loginMeta?.scope).toBe("storefront");
    expect(loginMeta?.description).toBe("Sign in to storefront app");
    expect(loginMeta?.jsonSchema).toMatchObject({
      type: "object",
      properties: {
        email: expect.objectContaining({ type: "string" }),
        password: expect.objectContaining({ type: "string" }),
      },
    });
  });
});
