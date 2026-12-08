import path from "node:path";
import { defineConfig } from "@qakit/core";
import { adminActions } from "./actions/admin.actions.js";
import { storefrontActions } from "./actions/storefront.actions.js";

const baseUrl = process.env.QAKIT_DEMO_URL ?? "http://127.0.0.1:4310";

export default defineConfig({
  workspaceRoot: path.resolve(import.meta.dirname),
  apps: {
    storefront: {
      baseUrl,
      description: "Customer-facing e-commerce storefront",
      db: { type: "sqlite", path: "./demo.db" },
    },
    admin: {
      baseUrl,
      description: "Internal order approval admin portal",
      db: { type: "sqlite", path: "./demo.db" },
    },
  },
  actions: [...storefrontActions, ...adminActions],
});
