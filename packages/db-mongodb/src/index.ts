import { type DbAdapter, type DbColumnInfo, QakitLogger, wrapError } from "@qakit-pw/core";
import { type Document, MongoClient, type MongoClientOptions, type Sort } from "mongodb";

export interface ReadOnlyMongoOptions {
  readonly uri: string;
  readonly dbName: string;
  readonly clientOptions?: MongoClientOptions;
  readonly logger?: QakitLogger;
  readonly timeoutMs?: number;
  readonly maxRows?: number;
}

const FORBIDDEN_OPERATORS = new Set(["$out", "$merge", "$where", "$function", "$accumulator"]);

export interface ParsedMongoQuerySpec {
  collection: string;
  operation: "find" | "countDocuments" | "aggregate";
  filter: Record<string, unknown>;
  projection?: Record<string, 0 | 1>;
  sort?: Record<string, 1 | -1>;
  limit?: number;
  pipeline?: Record<string, unknown>[];
}

function assertSafeMongoPayload(value: unknown, path = "$"): void {
  if (value === null || value === undefined || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      assertSafeMongoPayload(value[i], `${path}[${i}]`);
    }
    return;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_OPERATORS.has(k)) {
      throw new Error(`Read-only MongoDB guard blocked forbidden operator "${k}" at ${path}.${k}.`);
    }
    assertSafeMongoPayload(v, `${path}.${k}`);
  }
}

export function parseReadOnlyMongoQuery(rawQuery: string): ParsedMongoQuerySpec {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawQuery);
  } catch {
    throw new Error(
      'MongoDB query must be valid JSON: {"collection":"orders","operation":"find","filter":{}}',
    );
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("MongoDB query JSON must be an object.");
  }
  const obj = parsed as Record<string, unknown>;
  if (typeof obj.collection !== "string" || !obj.collection.trim()) {
    throw new Error('MongoDB query requires a non-empty "collection" string.');
  }
  const op = obj.operation ?? "find";
  if (op !== "find" && op !== "countDocuments" && op !== "aggregate") {
    throw new Error(`Read-only MongoDB guard blocked unsupported operation "${String(op)}".`);
  }
  const filter =
    obj.filter && typeof obj.filter === "object" && !Array.isArray(obj.filter)
      ? (obj.filter as Record<string, unknown>)
      : {};
  const pipeline = Array.isArray(obj.pipeline)
    ? (obj.pipeline as Record<string, unknown>[])
    : undefined;

  let projection: Record<string, 0 | 1> | undefined;
  if (obj.projection !== undefined) {
    if (!obj.projection || typeof obj.projection !== "object" || Array.isArray(obj.projection)) {
      throw new Error("Read-only MongoDB guard: projection must be a plain object.");
    }
    assertSafeMongoPayload(obj.projection, "projection");
    projection = {};
    for (const [k, v] of Object.entries(obj.projection as Record<string, unknown>)) {
      if (v !== 0 && v !== 1 && typeof v !== "boolean") {
        throw new Error(
          `Read-only MongoDB guard blocked non-boolean/0/1 projection value at projection.${k}.`,
        );
      }
      projection[k] = v === true ? 1 : v === false ? 0 : v;
    }
  }

  let sort: Record<string, 1 | -1> | undefined;
  if (obj.sort !== undefined) {
    if (!obj.sort || typeof obj.sort !== "object" || Array.isArray(obj.sort)) {
      throw new Error("Read-only MongoDB guard: sort must be a plain object.");
    }
    assertSafeMongoPayload(obj.sort, "sort");
    sort = {};
    for (const [k, v] of Object.entries(obj.sort as Record<string, unknown>)) {
      if (v !== 1 && v !== -1) {
        throw new Error(`Read-only MongoDB guard blocked invalid sort direction at sort.${k}.`);
      }
      sort[k] = v;
    }
  }

  assertSafeMongoPayload(filter, "filter");
  if (pipeline) {
    assertSafeMongoPayload(pipeline, "pipeline");
  }
  return {
    collection: obj.collection,
    operation: op,
    filter,
    ...(projection ? { projection } : {}),
    ...(sort ? { sort } : {}),
    ...(typeof obj.limit === "number" && obj.limit > 0
      ? { limit: Math.min(1000, Math.trunc(obj.limit)) }
      : {}),
    ...(pipeline ? { pipeline } : {}),
  };
}

/**
 * Strictly Read-Only MongoDB adapter implementing `@qakit-pw/core`'s `DbAdapter`:
 * - Only allows `find`, `countDocuments`, and `aggregate`.
 * - Rejects `$out`, `$merge`, `$where`, `$function`, `$accumulator` at any depth.
 * - Enforces `maxTimeMS` and `maxRows` caps.
 */
export class ReadOnlyMongoAdapter implements DbAdapter {
  readonly dialect = "mongodb" as const;
  readonly maxRows: number;
  private readonly client: MongoClient;
  private readonly dbName: string;
  private readonly logger: QakitLogger;
  private readonly timeoutMs: number;
  private connected = false;

  constructor(options: ReadOnlyMongoOptions) {
    this.logger = options.logger ?? new QakitLogger("silent");
    this.dbName = options.dbName;
    this.timeoutMs = Math.max(100, Math.min(300_000, Math.trunc(options.timeoutMs ?? 10_000)));
    this.maxRows = options.maxRows ?? 1000;
    this.client = new MongoClient(options.uri, options.clientOptions);
  }

  private async ensureConnected() {
    if (!this.connected) {
      await this.client.connect();
      this.connected = true;
    }
    return this.client.db(this.dbName);
  }

  async queryOne(
    queryJson: string,
    _params: unknown[] | Record<string, unknown> = [],
    opts?: { readonly timeoutMs?: number; readonly maxRows?: number },
  ): Promise<Record<string, unknown> | undefined> {
    const rows = await this.queryAll(queryJson, _params, opts);
    return rows[0];
  }

  async queryAll(
    queryJson: string,
    _params: unknown[] | Record<string, unknown> = [],
    opts?: { readonly timeoutMs?: number; readonly maxRows?: number },
  ): Promise<Record<string, unknown>[]> {
    this.logger.debug("db-mongodb.query", { query: queryJson });
    try {
      const spec = parseReadOnlyMongoQuery(queryJson);
      const db = await this.ensureConnected();
      const coll = db.collection(spec.collection);
      const maxTimeMS =
        opts?.timeoutMs !== undefined ? Math.max(1, Math.floor(opts.timeoutMs)) : this.timeoutMs;
      const effectiveMax =
        opts?.maxRows !== undefined ? Math.min(opts.maxRows, this.maxRows) : this.maxRows;
      const cap = Math.min(spec.limit ?? effectiveMax, effectiveMax);

      if (spec.operation === "countDocuments") {
        const count = await coll.countDocuments(spec.filter as Document, {
          maxTimeMS,
        });
        return [{ count }];
      }

      if (spec.operation === "aggregate") {
        const pipeline = [...(spec.pipeline ?? []), { $limit: cap }];
        const docs = await coll.aggregate(pipeline as Document[], { maxTimeMS }).toArray();
        return docs.map((d) => ({ ...d }));
      }

      let cursor = coll.find(spec.filter as Document, {
        projection: spec.projection as Document | undefined,
        maxTimeMS,
      });
      if (spec.sort) {
        cursor = cursor.sort(spec.sort as Sort);
      }
      const docs = await cursor.limit(cap).toArray();
      return docs.map((d) => ({ ...d }));
    } catch (err) {
      const isGuardError = err instanceof Error && /read-only mongodb guard/i.test(err.message);
      throw wrapError(err, {
        code: isGuardError ? "SECURITY_ERROR" : "DB_ACTION_ERROR",
        actionId: "db.mongodb",
        hint: isGuardError
          ? "Only read-only find, countDocuments, and safe aggregate queries are allowed."
          : 'Pass JSON query: {"collection":"orders","operation":"find","filter":{}}',
      });
    }
  }

  async listTables(): Promise<string[]> {
    const db = await this.ensureConnected();
    const list = await db.listCollections({}, { nameOnly: true }).toArray();
    return list.map((c) => c.name).sort();
  }

  async describeTable(collection: string): Promise<DbColumnInfo[]> {
    const rows = await this.queryAll(
      JSON.stringify({ collection, operation: "find", filter: {}, limit: 1 }),
    );
    const sample = rows[0];
    if (!sample) return [];
    return Object.entries(sample).map(([name, val]) => ({
      name,
      type: val === null ? "null" : Array.isArray(val) ? "array" : typeof val,
      nullable: true,
    }));
  }

  async close(): Promise<void> {
    if (this.connected) {
      await this.client.close().catch(() => {});
      this.connected = false;
    }
  }
}

export function createReadOnlyMongoAdapter(options: ReadOnlyMongoOptions): ReadOnlyMongoAdapter {
  return new ReadOnlyMongoAdapter(options);
}
