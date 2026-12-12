import { describe, expect, it } from "vitest";
import { createReadOnlyMongoAdapter } from "../src/index.js";

describe("@qakit-pw/db-mongodb ReadOnlyMongoAdapter", () => {
  it("blocks $out, $merge, $where and unsafe operations before connecting", async () => {
    const db = createReadOnlyMongoAdapter({
      uri: "mongodb://127.0.0.1:27017",
      dbName: "testdb",
    });

    await expect(
      db.queryAll(
        JSON.stringify({
          collection: "orders",
          operation: "aggregate",
          pipeline: [{ $match: {} }, { $out: "hacked" }],
        }),
      ),
    ).rejects.toMatchObject({ code: "SECURITY_ERROR" });

    await expect(
      db.queryOne(
        JSON.stringify({
          collection: "orders",
          operation: "find",
          filter: { $where: "this.a > 1" },
        }),
      ),
    ).rejects.toMatchObject({ code: "SECURITY_ERROR" });

    await expect(
      db.queryAll(
        JSON.stringify({
          collection: "orders",
          operation: "find",
          filter: {},
          projection: {
            evil: { $function: { body: "function() { return 1; }", args: [], lang: "js" } },
          },
        }),
      ),
    ).rejects.toMatchObject({ code: "SECURITY_ERROR" });

    expect(db.dialect).toBe("mongodb");
    expect(db.maxRows).toBe(1000);
    await db.close();
  });
});
