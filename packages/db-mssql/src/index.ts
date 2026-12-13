import {
  assertReadOnlySql,
  type DbAdapter,
  type DbColumnInfo,
  QakitLogger,
  wrapError,
} from "@qakit-pw/core";
import sql from "mssql";

export interface ReadOnlyMssqlOptions extends sql.config {
  readonly logger?: QakitLogger;
  readonly timeoutMs?: number;
  readonly maxRows?: number;
}

/**
 * Dual-layer Read-Only Microsoft SQL Server adapter implementing `@qakit-pw/core`'s `DbAdapter`:
 * 1) `assertReadOnlySql(query)` blocks any write or multi-statement query before sending.
 * 2) Enforces `readOnlyIntent: true`, `requestTimeout`, and `maxRows` caps.
 */
export class ReadOnlyMssqlAdapter implements DbAdapter {
  readonly dialect = "mssql" as const;
  readonly maxRows: number;
  private readonly pool: sql.ConnectionPool;
  private readonly poolReady: Promise<sql.ConnectionPool>;
  private readonly logger: QakitLogger;

  constructor(options: ReadOnlyMssqlOptions) {
    const { logger, timeoutMs, maxRows, options: driverOptions, ...config } = options;
    this.logger = logger ?? new QakitLogger("silent");
    this.maxRows = maxRows ?? 1000;
    const reqTimeout = Math.max(100, Math.min(300_000, Math.trunc(timeoutMs ?? 10_000)));
    this.pool = new sql.ConnectionPool({
      ...config,
      requestTimeout: reqTimeout,
      options: {
        ...driverOptions,
        readOnlyIntent: true,
      },
    });
    this.poolReady = this.pool.connect();
    // Prevent unhandled rejection when instantiated lazily in tests without live server
    this.poolReady.catch(() => {});
  }

  async queryOne(
    queryText: string,
    params: unknown[] | Record<string, unknown> = [],
    opts?: { readonly timeoutMs?: number; readonly maxRows?: number },
  ): Promise<Record<string, unknown> | undefined> {
    const rows = await this.queryAll(queryText, params, opts);
    return rows[0];
  }

  async queryAll(
    queryText: string,
    params: unknown[] | Record<string, unknown> = [],
    opts?: { readonly timeoutMs?: number; readonly maxRows?: number },
  ): Promise<Record<string, unknown>[]> {
    this.logger.debug("db-mssql.query", { sql: queryText });
    try {
      assertReadOnlySql(queryText);
      const cap = opts?.maxRows !== undefined ? Math.min(opts.maxRows, this.maxRows) : this.maxRows;
      const connected = await this.poolReady;
      const req = connected.request();
      if (Array.isArray(params)) {
        params.forEach((val, idx) => {
          req.input(`p${idx + 1}`, val);
        });
      } else {
        for (const [k, v] of Object.entries(params)) {
          req.input(k, v);
        }
      }
      const res = await req.query(queryText);
      const rows = Array.isArray(res.recordset) ? res.recordset : [];
      return rows.slice(0, cap).map((r) => ({ ...(r as Record<string, unknown>) }));
    } catch (err) {
      const isGuardError = err instanceof Error && /read-only sql guard/i.test(err.message);
      throw wrapError(err, {
        code: isGuardError ? "SECURITY_ERROR" : "DB_ACTION_ERROR",
        actionId: "db.mssql",
        hint: isGuardError
          ? "Only single-statement read-only SELECT/WITH/EXPLAIN queries are allowed."
          : "Verify SQL Server connection config, SQL syntax (@p1, @p2 placeholders), and read-only credentials.",
      });
    }
  }

  async listTables(): Promise<string[]> {
    const rows = await this.queryAll(
      "SELECT TABLE_NAME AS name FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME",
    );
    return rows.map((r) => String(r.name));
  }

  async describeTable(table: string): Promise<DbColumnInfo[]> {
    const rows = await this.queryAll(
      "SELECT COLUMN_NAME AS name, DATA_TYPE AS type, IS_NULLABLE AS nullable FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = @p1 ORDER BY ORDINAL_POSITION",
      [table],
    );
    return rows.map((r) => ({
      name: String(r.name),
      type: String(r.type),
      nullable: String(r.nullable).toUpperCase() === "YES",
    }));
  }

  async close(): Promise<void> {
    await this.pool.close().catch(() => {});
  }
}

export function createReadOnlyMssqlAdapter(options: ReadOnlyMssqlOptions): ReadOnlyMssqlAdapter {
  return new ReadOnlyMssqlAdapter(options);
}
