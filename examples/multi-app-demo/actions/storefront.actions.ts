import { defineAction } from "@qakit-pw/core";
import { z } from "zod";

export const storefrontActions = [
  defineAction({
    id: "storefront.login",
    scope: "storefront",
    description: "Open storefront and sign in with customer credentials",
    inputSchema: z.object({
      email: z.string().email().describe("Customer email address"),
      password: z.string().min(1).describe("Customer password"),
    }),
    async run(ctx, input) {
      await ctx.invoke("ui.goto", { url: "/storefront" });
      await ctx.invoke("ui.fill", { selector: "#email", value: input.email });
      await ctx.invoke("ui.fill", { selector: "#password", value: input.password });
      await ctx.invoke("ui.click", { selector: "#login-btn" });
      await ctx.invoke("ui.assertText", { selector: "#welcome", expected: input.email });
      return { email: input.email };
    },
  }),

  defineAction({
    id: "storefront.placeOrder",
    scope: "storefront",
    description: "Place a new order in storefront UI and return the created order ID",
    inputSchema: z.object({
      item: z.string().min(1).describe("Product name"),
      quantity: z.number().int().positive().describe("Order quantity"),
    }),
    async run(ctx, input) {
      await ctx.invoke("ui.fill", { selector: "#item", value: input.item });
      await ctx.invoke("ui.fill", { selector: "#qty", value: String(input.quantity) });
      await ctx.invoke("ui.click", { selector: "#place-order-btn" });
      await ctx.invoke("ui.assertText", {
        selector: "#order-result",
        expected: "Order Created:",
      });
      const text = (await ctx.ui!.page.locator("#order-result").innerText()).trim();
      const orderId = text.replace("Order Created:", "").trim();
      return { orderId };
    },
  }),
];
