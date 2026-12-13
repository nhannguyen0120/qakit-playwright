import {
  assertReadOnlySql,
  type DbAdapter,
  type DbColumnInfo,
  QakitLogger,
  wrapError,
} from "@qakit-pw/core";
import oracledb from "oracledb";

export interface ReadOnlyOracleOptions extends oracledb.PoolAttributes {
  readonly logger?: QakitLogger;
  readonly timeoutMs?: number;
  readonly maxRows?: number;
}

/**
 * Dual-layer Read-Only Oracle Database adapter (Pure JS Thin mode) implementing `DbAdapter`:
 * 1) `assertReadOnlySql(sql)` blocks any write or multi-statement query before sending.
 * 2) Enforces `SET TRANSACTION READ ONLY`, `callTimeout`, and `maxRows` caps per query.
 */
export class ReadOnlyOracleAdapter implements DbAdapter {
  readonly dialect = "oracle" as const;
  readonly maxRows: number;
  private poolPromise: Promise<oracledb.Pool> | undefined;
  private readonly poolAttrs: oracledb.PoolAttributes;
  private readonly logger: QakitLogger;
  private readonly timeoutMs: number;

  constructor(options: ReadOnlyOracleOptions) {
    const { logger, timeoutMs, maxRows, ...poolAttrs } = options;
    this.logger = logger ?? new QakitLogger("silent");
    this.timeoutMs = Math.max(100, Math.min(300_000, Math.trunc(timeoutMs ?? 10_000)));
    this.maxRows = maxRows ?? 1000;
    this.poolAttrs = poolAttrs;
  }

  private getPool(): Promise<oracledb.Pool> {
    if (!this.poolPromise) {
      this.poolPromise = oracledb.createPool(this.poolAttrs);
    }
    return this.poolPromise;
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
    this.logger.debug("db-oracle.query", { sql });
    try {
      assertReadOnlySql(sql);
      const timeout =
        opts?.timeoutMs !== undefined ? Math.max(1, Math.floor(opts.timeoutMs)) : this.timeoutMs;
      const cap = opts?.maxRows !== undefined ? Math.min(opts.maxRows, this.maxRows) : this.maxRows;
      const pool = await this.getPool();
      const conn = await pool.getConnection();
      try {
        conn.callTimeout = timeout;
        await conn.execute("SET TRANSACTION READ ONLY");
        const res = await conn.execute<Record<string, unknown>>(
          sql,
          params as oracledb.BindParameters,
          {
            outFormat: oracledb.OUT_FORMAT_OBJECT,
            maxRows: cap,
          },
        );
        await conn.rollback().catch(() => {});
        return Array.isArray(res.rows) ? res.rows.map((r) => ({ ...r })) : [];
      } finally {
        await conn.close().catch(() => {});
      }
    } catch (err) {
      const isGuardError = err instanceof Error && /read-only sql guard/i.test(err.message);
      throw wrapError(err, {
        code: isGuardError ? "SECURITY_ERROR" : "DB_ACTION_ERROR",
        actionId: "db.oracle",
        hint: isGuardError
          ? "Only single-statement read-only SELECT/WITH/EXPLAIN queries are allowed."
          : "Verify Oracle Thin connection string, SQL syntax (:1, :2 placeholders), and read-only credentials.",
      });
    }
  }

  async listTables(): Promise<string[]> {
    const rows = await this.queryAll(
      "SELECT table_name AS name FROM user_tables ORDER BY table_name",
    );
    return rows.map((r) => String(r.NAME ?? r.name));
  }

  async describeTable(table: string): Promise<DbColumnInfo[]> {
    const rows = await this.queryAll(
      "SELECT column_name AS name, data_type AS type, nullable FROM user_tab_columns WHERE table_name = :1 ORDER BY column_id",
      [table.toUpperCase()],
    );
    return rows.map((r) => ({
      name: String(r.NAME ?? r.name),
      type: String(r.TYPE ?? r.type),
      nullable: String(r.NULLABLE ?? r.nullable).toUpperCase() === "Y",
    }));
  }

  async close(): Promise<void> {
    if (this.poolPromise) {
      const pool = await this.poolPromise.catch(() => undefined);
      await pool?.close(0).catch(() => {});
    }
  }
}

export function createReadOnlyOracleAdapter(options: ReadOnlyOracleOptions): ReadOnlyOracleAdapter {
  return new ReadOnlyOracleAdapter(options);
}
