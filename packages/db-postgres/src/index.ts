import { assertReadOnlySql, type DbAdapter, QakitLogger, wrapError } from "@qakit/core";
import { Pool, type PoolConfig } from "pg";

export interface ReadOnlyPostgresOptions extends PoolConfig {
  readonly logger?: QakitLogger;
}

/**
 * Dual-layer Read-Only PostgreSQL adapter implementing `@qakit/core`'s `DbAdapter`:
 * 1) `assertReadOnlySql(sql)` blocks any write or multi-statement query before sending.
 * 2) Every connection runs inside `options: "-c default_transaction_read_only=on"` at PostgreSQL session level.
 */
export class ReadOnlyPostgresAdapter implements DbAdapter {
  private readonly pool: Pool;
  private readonly logger: QakitLogger;

  constructor(options: ReadOnlyPostgresOptions) {
    const { logger, options: pgOptions, ...poolConfig } = options;
    this.logger = logger ?? new QakitLogger("silent");
    const readOnlyFlag = "-c default_transaction_read_only=on";
    this.pool = new Pool({
      ...poolConfig,
      options: pgOptions ? `${pgOptions} ${readOnlyFlag}` : readOnlyFlag,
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
    this.logger.debug("db-postgres.query", { sql });
    try {
      assertReadOnlySql(sql);
      const client = await this.pool.connect();
      try {
        await client.query("BEGIN TRANSACTION READ ONLY");
        const res = await client.query(sql, params);
        await client.query("COMMIT");
        return res.rows.map((r) => ({ ...(r as Record<string, unknown>) }));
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

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export function createReadOnlyPostgresAdapter(
  options: ReadOnlyPostgresOptions,
): ReadOnlyPostgresAdapter {
  return new ReadOnlyPostgresAdapter(options);
}
