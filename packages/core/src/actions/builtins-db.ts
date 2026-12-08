import { z } from "zod";
import { defineAction } from "./define-action.js";
import type { ActionContext, ActionDefinition } from "./types.js";

function requireDb(ctx: ActionContext) {
  if (!ctx.db) {
    throw new Error(
      `Read-only DB adapter is not configured for app "${ctx.appId}". Hint: configure "db" in qakit.config.ts.`,
    );
  }
  return ctx.db;
}

/**
 * Built-in Read-Only Database Global Actions.
 */
export function createDbGlobalActions(): ActionDefinition[] {
  return [
    defineAction({
      id: "db.queryOne",
      scope: "global",
      description: "Execute a read-only SELECT query and return the first row",
      inputSchema: z.object({
        sql: z.string().min(1),
        params: z.array(z.unknown()).optional().default([]),
      }),
      async run(ctx, input) {
        return (await requireDb(ctx).queryOne(input.sql, input.params)) ?? null;
      },
    }),
    defineAction({
      id: "db.queryAll",
      scope: "global",
      description: "Execute a read-only SELECT query and return all matching rows",
      inputSchema: z.object({
        sql: z.string().min(1),
        params: z.array(z.unknown()).optional().default([]),
      }),
      async run(ctx, input) {
        return requireDb(ctx).queryAll(input.sql, input.params);
      },
    }),
    defineAction({
      id: "db.assertRow",
      scope: "global",
      description:
        "Execute a read-only SELECT query and assert expected column values on the first row",
      inputSchema: z.object({
        sql: z.string().min(1),
        params: z.array(z.unknown()).optional().default([]),
        expected: z.record(z.string(), z.unknown()),
      }),
      async run(ctx, input) {
        const row = await requireDb(ctx).queryOne(input.sql, input.params);
        if (!row) {
          throw new Error("DB row assertion failed: query returned no rows.");
        }
        for (const [col, expectedVal] of Object.entries(input.expected)) {
          if (JSON.stringify(row[col]) !== JSON.stringify(expectedVal)) {
            throw new Error(
              `DB column "${col}" mismatch: expected ${JSON.stringify(expectedVal)}, got ${JSON.stringify(row[col])}.`,
            );
          }
        }
        return row;
      },
    }),
  ];
}
