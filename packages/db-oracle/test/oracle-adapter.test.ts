import { describe, expect, it } from "vitest";
import { createReadOnlyOracleAdapter } from "../src/index.js";

describe("@qakit-pw/db-oracle ReadOnlyOracleAdapter", () => {
  it("blocks destructive SQL statements at the guardrail before connecting", async () => {
    const db = createReadOnlyOracleAdapter({
      user: "readonly",
      password: "secret",
      connectString: "127.0.0.1:1521/ORCLPDB1",
    });

    await expect(db.queryAll("UPDATE users SET role = 'admin'")).rejects.toMatchObject({
      code: "SECURITY_ERROR",
    });
    await expect(db.queryOne("DELETE FROM orders; SELECT 1 FROM DUAL")).rejects.toMatchObject({
      code: "SECURITY_ERROR",
    });
    expect(db.dialect).toBe("oracle");
    expect(db.maxRows).toBe(1000);
    await db.close();
  });
});
