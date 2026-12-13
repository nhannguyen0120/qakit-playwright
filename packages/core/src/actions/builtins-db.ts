import { z } from "zod";
import { QakitError } from "../errors.js";
import { DEFAULT_LIMITS } from "../limits.js";
import { defineAction } from "./define-action.js";
import { DbQueryOptionsSchema } from "./options/index.js";
import type { ActionContext, ActionDefinition, DbAdapter } from "./types.js";

function resolveDbCall(
  ctx: ActionContext,
  input: {
    params?: unknown[];
    namedParams?: Record<string, unknown>;
    timeoutMs?: number;
    maxRows?: number;
  },
) {
  const cap = ctx.limits?.db.maxRows ?? DEFAULT_LIMITS.db.maxRows;
  const maxRows = input.maxRows !== undefined ? Math.min(input.maxRows, cap) : cap;
  const params = input.namedParams ?? input.params ?? [];
  return {
    params,
    opts: {
      ...(input.timeoutMs !== undefined ? { timeoutMs: input.timeoutMs } : {}),
      maxRows,
    },
  };
}

function requireDb(ctx: ActionContext) {
  if (!ctx.db) {
    throw new Error(
      `Read-only DB adapter is not configured for app "${ctx.appId}". Hint: configure "db" in qakit.config.ts.`,
    );
  }
  return ctx.db;
}

function assertColumnExpectation(col: string, actual: unknown, expected: unknown): void {
  if (
    expected !== null &&
    typeof expected === "object" &&
    !Array.isArray(expected) &&
    Object.keys(expected).some((k) =>
      ["contains", "regex", "gt", "gte", "lt", "lte", "notNull"].includes(k),
    )
  ) {
    const matcher = expected as {
      contains?: string;
      regex?: string;
      gt?: number;
      gte?: number;
      lt?: number;
      lte?: number;
      notNull?: boolean;
    };
    if (matcher.notNull && (actual === null || actual === undefined)) {
      throw new Error(
        `DB column "${col}" mismatch: expected non-null value, got ${String(actual)}.`,
      );
    }
    if (matcher.contains !== undefined && !String(actual ?? "").includes(matcher.contains)) {
      throw new Error(
        `DB column "${col}" mismatch: expected to contain "${matcher.contains}", got ${JSON.stringify(actual)}.`,
      );
    }
    if (matcher.regex !== undefined && !new RegExp(matcher.regex).test(String(actual ?? ""))) {
      throw new Error(
        `DB column "${col}" mismatch: "${String(actual)}" did not match /${matcher.regex}/.`,
      );
    }
    const num = Number(actual);
    if (matcher.gt !== undefined && !(num > matcher.gt)) {
      throw new Error(
        `DB column "${col}" mismatch: expected > ${matcher.gt}, got ${String(actual)}.`,
      );
    }
    if (matcher.gte !== undefined && !(num >= matcher.gte)) {
      throw new Error(
        `DB column "${col}" mismatch: expected >= ${matcher.gte}, got ${String(actual)}.`,
      );
    }
    if (matcher.lt !== undefined && !(num < matcher.lt)) {
      throw new Error(
        `DB column "${col}" mismatch: expected < ${matcher.lt}, got ${String(actual)}.`,
      );
    }
    if (matcher.lte !== undefined && !(num <= matcher.lte)) {
      throw new Error(
        `DB column "${col}" mismatch: expected <= ${matcher.lte}, got ${String(actual)}.`,
      );
    }
    return;
  }

  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `DB column "${col}" mismatch: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}.`,
    );
  }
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
        ...DbQueryOptionsSchema.shape,
      }),
      async run(ctx, input) {
        const db = requireDb(ctx);
        const { params, opts } = resolveDbCall(ctx, input);
        const row = (await db.queryOne(input.sql, params, opts)) ?? null;
        ctx.setStepReport?.({
          kind: "db",
          summary: row ? "Returned 1 row" : "Returned 0 rows",
          metrics: { dialect: db.dialect ?? "sql", rowCount: row ? 1 : 0 },
        });
        return row;
      },
    }),
    defineAction({
      id: "db.queryAll",
      scope: "global",
      description: "Execute a read-only SELECT query and return all matching rows",
      inputSchema: z.object({
        sql: z.string().min(1),
        ...DbQueryOptionsSchema.shape,
      }),
      async run(ctx, input) {
        const db = requireDb(ctx);
        const { params, opts } = resolveDbCall(ctx, input);
        const rows = await db.queryAll(input.sql, params, opts);
        ctx.setStepReport?.({
          kind: "db",
          summary: `Returned ${rows.length} row(s)`,
          metrics: { dialect: db.dialect ?? "sql", rowCount: rows.length },
        });
        return rows;
      },
    }),
    defineAction({
      id: "db.assertRow",
      scope: "global",
      description:
        "Execute a read-only SELECT query and assert column values or matchers (contains, regex, gt, gte, lt, lte, notNull) on the first row",
      inputSchema: z.object({
        sql: z.string().min(1),
        ...DbQueryOptionsSchema.shape,
        expected: z.record(z.string(), z.unknown()),
      }),
      async run(ctx, input) {
        const db = requireDb(ctx);
        const { params, opts } = resolveDbCall(ctx, input);
        const row = await db.queryOne(input.sql, params, opts);
        if (!row) {
          throw new Error("DB row assertion failed: query returned no rows.");
        }
        for (const [col, expectedVal] of Object.entries(input.expected)) {
          assertColumnExpectation(col, row[col], expectedVal);
        }
        ctx.setStepReport?.({
          kind: "db",
          summary: `Asserted ${Object.keys(input.expected).length} column(s) on first row`,
          metrics: { dialect: db.dialect ?? "sql", rowCount: 1 },
        });
        return row;
      },
    }),
    defineAction({
      id: "db.assertCount",
      scope: "global",
      description:
        "Execute a read-only query and assert the returned row count (exact, min, or max)",
      inputSchema: z.object({
        sql: z.string().min(1),
        ...DbQueryOptionsSchema.shape,
        exact: z.number().int().min(0).optional(),
        min: z.number().int().min(0).optional(),
        max: z.number().int().min(0).optional(),
      }),
      async run(ctx, input) {
        const db = requireDb(ctx);
        const { params, opts } = resolveDbCall(ctx, input);
        const rows = await db.queryAll(input.sql, params, opts);
        const count = rows.length;
        if (input.exact !== undefined && count !== input.exact) {
          throw new Error(
            `DB count assertion failed: expected ${input.exact} row(s), got ${count}.`,
          );
        }
        if (input.min !== undefined && count < input.min) {
          throw new Error(
            `DB count assertion failed: expected >= ${input.min} row(s), got ${count}.`,
          );
        }
        if (input.max !== undefined && count > input.max) {
          throw new Error(
            `DB count assertion failed: expected <= ${input.max} row(s), got ${count}.`,
          );
        }
        ctx.setStepReport?.({
          kind: "db",
          summary: `Asserted row count = ${count}`,
          metrics: { dialect: db.dialect ?? "sql", rowCount: count },
        });
        return { count };
      },
    }),
    defineAction({
      id: "db.assertNoRows",
      scope: "global",
      description: "Execute a read-only query and assert that 0 rows are returned",
      inputSchema: z.object({
        sql: z.string().min(1),
        ...DbQueryOptionsSchema.shape,
      }),
      async run(ctx, input) {
        const db = requireDb(ctx);
        const { params, opts } = resolveDbCall(ctx, input);
        const rows = await db.queryAll(input.sql, params, opts);
        if (rows.length > 0) {
          throw new Error(`DB empty assertion failed: expected 0 rows, got ${rows.length}.`);
        }
        ctx.setStepReport?.({
          kind: "db",
          summary: "Verified 0 rows returned",
          metrics: { dialect: db.dialect ?? "sql", rowCount: 0 },
        });
        return { count: 0 };
      },
    }),
    defineAction({
      id: "db.waitForRow",
      scope: "global",
      description:
        "Poll a read-only query until a row exists (and optionally matches expected column assertions)",
      inputSchema: z.object({
        sql: z.string().min(1),
        ...DbQueryOptionsSchema.shape,
        expected: z.record(z.string(), z.unknown()).optional(),
        timeoutMs: z.number().int().positive().default(5000),
        intervalMs: z.number().int().positive().default(250),
      }),
      async run(ctx, input) {
        const db = requireDb(ctx);
        const { params, opts } = resolveDbCall(ctx, input);
        const deadline = Date.now() + input.timeoutMs;
        let lastErr: unknown;
        while (true) {
          try {
            const row = await db.queryOne(input.sql, params, opts);
            if (row) {
              if (input.expected) {
                for (const [col, expectedVal] of Object.entries(input.expected)) {
                  assertColumnExpectation(col, row[col], expectedVal);
                }
              }
              ctx.setStepReport?.({
                kind: "db",
                summary: "Row condition satisfied",
                metrics: { dialect: db.dialect ?? "sql", rowCount: 1 },
              });
              return row;
            }
            lastErr = new Error("Query returned 0 rows");
          } catch (err) {
            if (
              (err instanceof QakitError && err.code === "SECURITY_ERROR") ||
              (err instanceof Error && /read-only/i.test(err.message))
            ) {
              throw err;
            }
            lastErr = err;
          }
          if (Date.now() >= deadline) {
            throw new Error(
              `db.waitForRow timed out after ${input.timeoutMs}ms: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`,
            );
          }
          await new Promise((r) => setTimeout(r, input.intervalMs));
        }
      },
    }),
    defineAction({
      id: "db.listTables",
      scope: "global",
      description: "List available tables/collections from the read-only DB adapter",
      inputSchema: z.object({}),
      async run(ctx) {
        const db: DbAdapter = requireDb(ctx);
        if (!db.listTables) {
          throw new Error("Current DB adapter does not support listTables().");
        }
        const tables = await db.listTables();
        return { tables, count: tables.length };
      },
    }),
    defineAction({
      id: "db.describeTable",
      scope: "global",
      description: "Inspect columns and types for a table in the read-only DB adapter",
      inputSchema: z.object({
        table: z.string().min(1),
      }),
      async run(ctx, input) {
        const db: DbAdapter = requireDb(ctx);
        if (!db.describeTable) {
          throw new Error("Current DB adapter does not support describeTable().");
        }
        const columns = await db.describeTable(input.table);
        return { table: input.table, columns };
      },
    }),
  ];
}
