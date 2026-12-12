import { describe, expect, it } from "vitest";
import { createReadOnlyMssqlAdapter } from "../src/index.js";

describe("@qakit-pw/db-mssql ReadOnlyMssqlAdapter", () => {
  it("blocks destructive SQL statements at the guardrail before connecting", async () => {
    const db = createReadOnlyMssqlAdapter({
      server: "127.0.0.1",
      database: "testdb",
      user: "readonly",
      password: "secret",
    });

    await expect(db.queryAll("DELETE FROM users")).rejects.toMatchObject({
      code: "SECURITY_ERROR",
    });
    await expect(db.queryOne("DROP TABLE orders; SELECT 1")).rejects.toMatchObject({
      code: "SECURITY_ERROR",
    });
    expect(db.dialect).toBe("mssql");
    expect(db.maxRows).toBe(1000);
    await db.close();
  });
});
