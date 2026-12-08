import { assertReadOnlySql, type DbAdapter, QakitLogger, wrapError } from "@qakit/core";
import mysql, { type Pool, type PoolOptions } from "mysql2/promise";

export interface ReadOnlyMysqlOptions extends PoolOptions {
  readonly logger?: QakitLogger;
}

/**
 * Dual-layer Read-Only MySQL adapter implementing `@qakit/core`'s `DbAdapter`:
 * 1) `assertReadOnlySql(sql)` blocks any write or multi-statement query before sending.
 * 2) Disables `multipleStatements` and enforces `SET SESSION TRANSACTION READ ONLY` per connection.
 */
export class ReadOnlyMysqlAdapter implements DbAdapter {
  private readonly pool: Pool;
  private readonly logger: QakitLogger;

  constructor(options: ReadOnlyMysqlOptions) {
    const { logger, ...poolOpts } = options;
    this.logger = logger ?? new QakitLogger("silent");
    this.pool = mysql.createPool({
      ...poolOpts,
      multipleStatements: false,
    });
  }

  async queryOne(
    sql: string,
    params: unknown[] = [],
  ): Promise<Record<string, unknown> | undefined> {
    const rows = await this.queryAll(sql, params);
    return rows[0];
  }

  async queryAll(sql: string, params: unknown[] = []): Promise<Record<string, unknown>[]> {
    this.logger.debug("db-mysql.query", { sql });
    try {
      assertReadOnlySql(sql);
      const conn = await this.pool.getConnection();
      try {
        await conn.query("SET SESSION TRANSACTION READ ONLY");
        const [rows] = await conn.execute({ sql, values: params });
        return Array.isArray(rows) ? rows.map((r) => ({ ...(r as Record<string, unknown>) })) : [];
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
          : "Verify MySQL connection config, SQL syntax (? placeholders), and read-only credentials.",
      });
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export function createReadOnlyMysqlAdapter(options: ReadOnlyMysqlOptions): ReadOnlyMysqlAdapter {
  return new ReadOnlyMysqlAdapter(options);
}
