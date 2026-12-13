import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { DbAdapter, DbColumnInfo, DbDialect } from "../actions/types.js";
import { wrapError } from "../errors.js";
import { QakitLogger } from "../logger.js";
import { assertReadOnlySql } from "../security/sql-guard.js";

const DEFAULT_MAX_ROWS = 1000;

/**
 * Built-in SQLite adapter enforcing dual read-only protection:
 * 1) SQL query guardrail (blocks any write/multi-statement SQL)
 * 2) SQLite opened with `{ readOnly: true }` at the driver level.
 */
export class ReadOnlySqliteAdapter implements DbAdapter {
  readonly dialect: DbDialect = "sqlite";
  readonly maxRows: number;
  private readonly db: DatabaseSync;

  constructor(
    dbPath: string,
    private readonly logger: QakitLogger = new QakitLogger("silent"),
    options: { maxRows?: number } = {},
  ) {
    this.maxRows = options.maxRows ?? DEFAULT_MAX_ROWS;
    try {
      this.db = new DatabaseSync(dbPath, { readOnly: true });
    } catch (err) {
      throw wrapError(err, {
        code: "DB_ACTION_ERROR",
        hint: `Verify SQLite database file exists and is readable at "${dbPath}".`,
      });
    }
  }

  async queryOne(
    sql: string,
    params: unknown[] | Record<string, unknown> = [],
    _opts?: { readonly timeoutMs?: number; readonly maxRows?: number },
  ): Promise<Record<string, unknown> | undefined> {
    this.logger.debug("db.queryOne", { sql });
    try {
      assertReadOnlySql(sql);
      const stmt = this.db.prepare(sql);
      const row = (
        Array.isArray(params)
          ? stmt.get(...(params as SQLInputValue[]))
          : stmt.get(params as Record<string, SQLInputValue>)
      ) as Record<string, unknown> | undefined;
      return row ? { ...row } : undefined;
    } catch (err) {
      const isGuardError = err instanceof Error && /read-only sql guard/i.test(err.message);
      const wrapped = wrapError(err, {
        code: isGuardError ? "SECURITY_ERROR" : "DB_ACTION_ERROR",
        actionId: "db.queryOne",
        hint: isGuardError
          ? "Only single-statement read-only SELECT/WITH/EXPLAIN queries are allowed."
          : "Verify SQL syntax, table names, and bound parameters.",
      });
      this.logger.error("db.queryOne failed", { code: wrapped.code });
      throw wrapped;
    }
  }

  async queryAll(
    sql: string,
    params: unknown[] | Record<string, unknown> = [],
    opts?: { readonly timeoutMs?: number; readonly maxRows?: number },
  ): Promise<Record<string, unknown>[]> {
    this.logger.debug("db.queryAll", { sql });
    try {
      assertReadOnlySql(sql);
      const stmt = this.db.prepare(sql);
      const rows = (
        Array.isArray(params)
          ? stmt.all(...(params as SQLInputValue[]))
          : stmt.all(params as Record<string, SQLInputValue>)
      ) as Record<string, unknown>[];
      const cap = opts?.maxRows !== undefined ? Math.min(opts.maxRows, this.maxRows) : this.maxRows;
      return rows.slice(0, cap).map((row) => ({ ...row }));
    } catch (err) {
      const isGuardError = err instanceof Error && /read-only sql guard/i.test(err.message);
      const wrapped = wrapError(err, {
        code: isGuardError ? "SECURITY_ERROR" : "DB_ACTION_ERROR",
        actionId: "db.queryAll",
        hint: isGuardError
          ? "Only single-statement read-only SELECT/WITH/EXPLAIN queries are allowed."
          : "Verify SQL syntax, table names, and bound parameters.",
      });
      this.logger.error("db.queryAll failed", { code: wrapped.code });
      throw wrapped;
    }
  }

  async listTables(): Promise<string[]> {
    const rows = await this.queryAll(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    );
    return rows.map((r) => String(r.name));
  }

  async describeTable(table: string): Promise<DbColumnInfo[]> {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table)) {
      throw new Error(`Invalid SQLite table name "${table}".`);
    }
    const stmt = this.db.prepare(`PRAGMA table_info("${table}")`);
    const rows = stmt.all() as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      name: String(r.name),
      type: String(r.type || "ANY"),
      nullable: Number(r.notnull) === 0,
    }));
  }

  async close(): Promise<void> {
    this.db.close();
  }
}
