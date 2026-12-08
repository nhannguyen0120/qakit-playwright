import { describe, expect, it } from "vitest";
import { ReadOnlyPostgresAdapter } from "../src/index.js";

describe("ReadOnlyPostgresAdapter", () => {
  it("blocks destructive SQL before touching the network/pool", async () => {
    const adapter = new ReadOnlyPostgresAdapter({
      connectionString: "postgres://readonly:pass@127.0.0.1:5432/demo",
    });
    try {
      await expect(adapter.queryOne("DELETE FROM orders")).rejects.toThrow(/SECURITY_ERROR/);
      await expect(adapter.queryAll("SELECT 1; DROP TABLE orders")).rejects.toThrow(
        /SECURITY_ERROR/,
      );
    } finally {
      await adapter.close();
    }
  });
});
