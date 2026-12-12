import { defineAction } from "@qakit-pw/core";
import { z } from "zod";

export const adminActions = [
  defineAction({
    id: "admin.approveLatestOrder",
    scope: "admin",
    description: "Open Admin Portal and approve the latest order",
    inputSchema: z.object({}),
    async run(ctx) {
      await ctx.invoke("ui.goto", { url: "/admin" });
      await ctx.invoke("ui.assertVisible", { selector: ".approve-btn" });
      await ctx.invoke("ui.click", { selector: ".approve-btn" });
      await ctx.invoke("ui.assertText", { selector: "#admin-status", expected: "Approved" });
      const text = (await ctx.ui!.page.locator("#admin-status").innerText()).trim();
      const orderId = text.replace("Approved", "").trim();
      return { approvedOrderId: orderId };
    },
  }),
];
