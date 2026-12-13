import {
  assertReadOnlySql,
  type DbAdapter,
  type DbColumnInfo,
  QakitLogger,
  wrapError,
} from "@qakit-pw/core";
import { Pool, type PoolConfig } from "pg";

export interface ReadOnlyPostgresOptions extends PoolConfig {
  readonly logger?: QakitLogger;
  readonly timeoutMs?: number;
  readonly maxRows?: number;
}

/**
 * Dual-layer Read-Only PostgreSQL adapter implementing `@qakit-pw/core`'s `DbAdapter`:
 * 1) `assertReadOnlySql(sql)` blocks any write or multi-statement query before sending.
 * 2) Every connection runs inside `options: "-c default_transaction_read_only=on"` + `statement_timeout`.
 */
export class ReadOnlyPostgresAdapter implements DbAdapter {
  readonly dialect = "postgres" as const;
  readonly maxRows: number;
  private readonly pool: Pool;
  private readonly logger: QakitLogger;
  private readonly timeoutMs: number;

  constructor(options: ReadOnlyPostgresOptions) {
    const { logger, timeoutMs, maxRows, options: pgOptions, ...poolConfig } = options;
    for (const val of [
      poolConfig.connectionString,
      poolConfig.user,
      poolConfig.password,
      poolConfig.database,
      poolConfig.host,
      poolConfig.application_name,
      pgOptions,
    ]) {
      if (typeof val === "string" && val.includes("\0")) {
        throw new Error("Invalid PostgreSQL connection option: NUL byte is not permitted.");
      }
    }
    if (
      typeof poolConfig.connectionString === "string" &&
      /%00/i.test(poolConfig.connectionString)
    ) {
      throw new Error("Invalid PostgreSQL connectionString: encoded NUL byte is not permitted.");
    }
    this.logger = logger ?? new QakitLogger("silent");
    this.timeoutMs = Math.max(100, Math.min(300_000, Math.trunc(timeoutMs ?? 10_000)));
    this.maxRows = maxRows ?? 1000;
    const readOnlyFlag = "-c default_transaction_read_only=on";
    this.pool = new Pool({
      ...poolConfig,
      options: pgOptions ? `${pgOptions} ${readOnlyFlag}` : readOnlyFlag,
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
    this.logger.debug("db-postgres.query", { sql });
    try {
      assertReadOnlySql(sql);
      if (!Array.isArray(params)) {
        throw new Error("PostgreSQL adapter requires positional $1, $2 array params.");
      }
      const timeout =
        opts?.timeoutMs !== undefined && Number.isFinite(opts.timeoutMs)
          ? Math.max(100, Math.min(300_000, Math.floor(opts.timeoutMs)))
          : this.timeoutMs;
      const cap = opts?.maxRows !== undefined ? Math.min(opts.maxRows, this.maxRows) : this.maxRows;
      const client = await this.pool.connect();
      try {
        await client.query("BEGIN TRANSACTION READ ONLY");
        await client.query(`SET LOCAL statement_timeout = ${timeout}`);
        const res = await client.query(sql, params);
        await client.query("COMMIT");
        return res.rows.slice(0, cap).map((r) => ({ ...(r as Record<string, unknown>) }));
      } catch (innerErr) {
        await client.query("ROLLBACK").catch(() => {});
        throw innerErr;
      } finally {
        client.release();
      }
    } catch (err) {
      const isGuardError = err instanceof Error && /read-only sql guard/i.test(err.message);
      throw wrapError(err, {
        code: isGuardError ? "SECURITY_ERROR" : "DB_ACTION_ERROR",
        actionId: "db.postgres",
        hint: isGuardError
          ? "Only single-statement read-only SELECT/WITH/EXPLAIN queries are allowed."
          : "Verify PostgreSQL connection config, SQL syntax ($1, $2 placeholders), and read-only credentials.",
      });
    }
  }

  async listTables(): Promise<string[]> {
    const rows = await this.queryAll(
      "SELECT table_name AS name FROM information_schema.tables WHERE table_schema NOT IN ('information_schema', 'pg_catalog') AND table_type = 'BASE TABLE' ORDER BY table_name",
    );
    return rows.map((r) => String(r.name));
  }

  async describeTable(table: string): Promise<DbColumnInfo[]> {
    const rows = await this.queryAll(
      "SELECT column_name AS name, data_type AS type, is_nullable AS nullable FROM information_schema.columns WHERE table_name = $1 ORDER BY ordinal_position",
      [table],
    );
    return rows.map((r) => ({
      name: String(r.name),
      type: String(r.type),
      nullable: String(r.nullable).toUpperCase() === "YES",
    }));
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export function createReadOnlyPostgresAdapter(
  options: ReadOnlyPostgresOptions,
): ReadOnlyPostgresAdapter {
  return new ReadOnlyPostgresAdapter(options);
}
