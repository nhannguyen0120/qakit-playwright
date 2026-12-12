import path from "node:path";
import { defineConfig, defineDomainPack, type QakitPlugin } from "@qakit-pw/core";
import { adminActions } from "./actions/admin.actions.js";
import { storefrontActions } from "./actions/storefront.actions.js";

const baseUrl = process.env.QAKIT_DEMO_URL ?? "http://127.0.0.1:4310";

const storefrontPack = defineDomainPack({
  domain: "ecommerce-storefront",
  appId: "storefront",
  description: "Scoped capabilities, presets, and defaults for customer storefront flows",
  capabilities: ["ui", "api", "db", "domain"],
  presets: {
    "storefront.placeOrder": {
      "Single Keyboard": { item: "Mechanical Keyboard", quantity: 1 },
      "Bulk Monitor (x3)": { item: "4K Monitor", quantity: 3 },
    },
  },
});

const adminPack = defineDomainPack({
  domain: "order-admin-portal",
  appId: "admin",
  description: "Scoped capabilities for internal order approval workflows",
  capabilities: ["ui", "api", "db", "domain"],
});

const storefrontPlugin: QakitPlugin = {
  id: "demo-storefront-plugin",
  capability: "domain",
  version: "1.0.0",
  actions: storefrontActions,
};

export default defineConfig({
  workspaceRoot: path.resolve(import.meta.dirname),
  apps: {
    storefront: {
      baseUrl,
      description: "Customer-facing e-commerce storefront",
      capabilities: ["ui", "api", "db", "domain"],
      db: { type: "sqlite", path: "./demo.db" },
    },
    admin: {
      baseUrl,
      description: "Internal order approval admin portal",
      capabilities: ["ui", "api", "db", "domain"],
      db: { type: "sqlite", path: "./demo.db" },
    },
  },
  plugins: [storefrontPlugin],
  domainPacks: [storefrontPack, adminPack],
  actions: adminActions,
});
