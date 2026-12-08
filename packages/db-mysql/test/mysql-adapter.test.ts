import { describe, expect, it } from "vitest";
import { ReadOnlyMysqlAdapter } from "../src/index.js";

describe("ReadOnlyMysqlAdapter", () => {
  it("blocks destructive SQL before acquiring a connection", async () => {
    const adapter = new ReadOnlyMysqlAdapter({
      host: "127.0.0.1",
      user: "readonly",
      database: "demo",
    });
    try {
      await expect(adapter.queryOne("UPDATE orders SET status = 'X'")).rejects.toThrow(
        /SECURITY_ERROR/,
      );
      await expect(adapter.queryAll("SELECT 1; DROP TABLE orders")).rejects.toThrow(
        /SECURITY_ERROR/,
      );
    } finally {
      await adapter.close();
    }
  });
});
