declare module "oracledb" {
  export interface PoolAttributes {
    user?: string;
    password?: string;
    connectString?: string;
    connectionString?: string;
    poolMin?: number;
    poolMax?: number;
  }

  export interface Connection {
    callTimeout: number;
    execute<T = Record<string, unknown>>(
      sql: string,
      bindParams?: unknown[] | Record<string, unknown>,
      options?: { outFormat?: number; maxRows?: number },
    ): Promise<{ rows?: T[] }>;
    rollback(): Promise<void>;
    close(): Promise<void>;
  }

  export interface Pool {
    getConnection(): Promise<Connection>;
    close(drainTime?: number): Promise<void>;
  }

  export type BindParameters = unknown[] | Record<string, unknown>;
  export const OUT_FORMAT_OBJECT: number;
  export function createPool(attrs: PoolAttributes): Promise<Pool>;
}
