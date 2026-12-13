import {
  assertReadOnlySql,
  type DbAdapter,
  type DbColumnInfo,
  QakitLogger,
  wrapError,
} from "@qakit-pw/core";
import mysql, { type Pool, type PoolOptions } from "mysql2/promise";

export interface ReadOnlyMysqlOptions extends PoolOptions {
  readonly dialect?: "mysql" | "mariadb";
  readonly logger?: QakitLogger;
  readonly timeoutMs?: number;
  readonly maxRows?: number;
}

/**
 * Dual-layer Read-Only MySQL / MariaDB adapter implementing `@qakit-pw/core`'s `DbAdapter`:
 * 1) `assertReadOnlySql(sql)` blocks any write or multi-statement query before sending.
 * 2) Disables `multipleStatements`, enforces `SET SESSION TRANSACTION READ ONLY`, and sets query timeout + maxRows.
 */
export class ReadOnlyMysqlAdapter implements DbAdapter {
  readonly dialect: "mysql" | "mariadb";
  readonly maxRows: number;
  private readonly pool: Pool;
  private readonly logger: QakitLogger;
  private readonly timeoutMs: number;

  constructor(options: ReadOnlyMysqlOptions) {
    const { dialect, logger, timeoutMs, maxRows, ...poolOpts } = options;
    this.dialect = dialect ?? "mysql";
    this.logger = logger ?? new QakitLogger("silent");
    this.timeoutMs = Math.max(100, Math.min(300_000, Math.trunc(timeoutMs ?? 10_000)));
    this.maxRows = maxRows ?? 1000;
    this.pool = mysql.createPool({
      ...poolOpts,
      multipleStatements: false,
    });
  }

  async queryOne(
    sql: string,
    params: unknown[] | Record<string, unknown> = [],
    opts?: { readonly timeoutMs?: number; readonly maxRows?: number },
  ): Promise<Record<string, unknown> | undefined> {
    const rows = await this.queryAll(sql, params, opts);
    return rows[0];
  }

  async queryAll(
    sql: string,
    params: unknown[] | Record<string, unknown> = [],
    opts?: { readonly timeoutMs?: number; readonly maxRows?: number },
  ): Promise<Record<string, unknown>[]> {
    this.logger.debug("db-mysql.query", { sql });
    try {
      assertReadOnlySql(sql);
      if (!Array.isArray(params)) {
        throw new Error("MySQL adapter requires positional ? array params.");
      }
      const timeout =
        opts?.timeoutMs !== undefined ? Math.max(1, Math.floor(opts.timeoutMs)) : this.timeoutMs;
      const cap = opts?.maxRows !== undefined ? Math.min(opts.maxRows, this.maxRows) : this.maxRows;
      const conn = await this.pool.getConnection();
      try {
        await conn.query("SET SESSION TRANSACTION READ ONLY");
        const [rows] = await conn.execute({
          sql,
          values: params as unknown[],
          timeout,
        });
        return Array.isArray(rows)
          ? rows.slice(0, cap).map((r) => ({ ...(r as Record<string, unknown>) }))
          : [];
      } finally {
        conn.release();
      }
    } catch (err) {
      const isGuardError = err instanceof Error && /read-only sql guard/i.test(err.message);
      throw wrapError(err, {
        code: isGuardError ? "SECURITY_ERROR" : "DB_ACTION_ERROR",
        actionId: "db.mysql",
        hint: isGuardError
          ? "Only single-statement read-only SELECT/WITH/EXPLAIN queries are allowed."
          : "Verify MySQL/MariaDB connection config, SQL syntax (? placeholders), and read-only credentials.",
      });
    }
  }

  async listTables(): Promise<string[]> {
    const rows = await this.queryAll(
      "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = DATABASE() ORDER BY table_name",
    );
    return rows.map((r) => String(r.name ?? r.TABLE_NAME));
  }

  async describeTable(table: string): Promise<DbColumnInfo[]> {
    const rows = await this.queryAll(
      "SELECT column_name AS name, data_type AS type, is_nullable AS nullable FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? ORDER BY ordinal_position",
      [table],
    );
    return rows.map((r) => ({
      name: String(r.name ?? r.COLUMN_NAME),
      type: String(r.type ?? r.DATA_TYPE),
      nullable: String(r.nullable ?? r.IS_NULLABLE).toUpperCase() === "YES",
    }));
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export function createReadOnlyMysqlAdapter(options: ReadOnlyMysqlOptions): ReadOnlyMysqlAdapter {
  return new ReadOnlyMysqlAdapter(options);
}
