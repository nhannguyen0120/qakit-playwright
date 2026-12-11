import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveSafePath } from "../src/security/path-guard.js";
import { redactSecrets } from "../src/security/secret-redactor.js";
import { assertReadOnlySql } from "../src/security/sql-guard.js";
import { assertAllowedTargetUrl } from "../src/security/target-guard.js";

describe("SqlGuard (assertReadOnlySql)", () => {
  it("allows single SELECT, WITH, and EXPLAIN statements", () => {
    expect(() => assertReadOnlySql("SELECT * FROM orders WHERE id = ?")).not.toThrow();
    expect(() => assertReadOnlySql("  select id, status from orders;  ")).not.toThrow();
    expect(() =>
      assertReadOnlySql("WITH recent AS (SELECT * FROM orders) SELECT * FROM recent"),
    ).not.toThrow();
    expect(() => assertReadOnlySql("EXPLAIN SELECT * FROM orders")).not.toThrow();
  });

  it("blocks destructive or write statements", () => {
    const forbidden = [
      "DELETE FROM orders",
      "UPDATE orders SET status = 'PAID'",
      "INSERT INTO orders VALUES (1, 'NEW')",
      "DROP TABLE orders",
      "ALTER TABLE orders ADD COLUMN x TEXT",
      "TRUNCATE TABLE orders",
      "ATTACH DATABASE 'other.db' AS other",
      "PRAGMA writable_schema = ON",
      "REPLACE INTO orders VALUES (1, 'X')",
    ];
    for (const sql of forbidden) {
      expect(() => assertReadOnlySql(sql), `Expected block for: ${sql}`).toThrow(/read-only/i);
    }
  });

  it("blocks multi-statement SQL injection attempts", () => {
    expect(() => assertReadOnlySql("SELECT 1; DROP TABLE orders")).toThrow(/multiple statements/i);
    expect(() => assertReadOnlySql("SELECT 1; -- comment\nDELETE FROM orders")).toThrow(
      /multiple statements/i,
    );
  });

  it("blocks write keywords hidden inside CTEs or comments", () => {
    expect(() =>
      assertReadOnlySql("WITH x AS (DELETE FROM orders RETURNING *) SELECT * FROM x"),
    ).toThrow(/read-only/i);
    expect(() => assertReadOnlySql("/* sneaky */ DELETE FROM orders")).toThrow(/read-only/i);
  });

  it("allows semicolons inside single-quoted string literals", () => {
    expect(() => assertReadOnlySql("SELECT * FROM orders WHERE note = 'a;b'")).not.toThrow();
  });

  it("blocks quoted-identifier desync, MySQL # comments, dollar-quotes, and INTO OUTFILE", () => {
    expect(() => assertReadOnlySql(`SELECT "a'b" FROM users; DROP TABLE users -- '`)).toThrow(
      /multiple statements/i,
    );
    expect(() => assertReadOnlySql("SELECT 1 # '\n; DROP TABLE orders -- '")).toThrow(
      /multiple statements/i,
    );
    expect(() => assertReadOnlySql("SELECT * INTO OUTFILE '/tmp/pwn.txt' FROM orders")).toThrow(
      /read-only/i,
    );
    expect(() => assertReadOnlySql("SELECT $$unclosed")).toThrow(/unclosed/i);
    expect(() => assertReadOnlySql("SELECT 'unclosed")).toThrow(/unclosed/i);
    expect(() => assertReadOnlySql("SELECT /* unclosed")).toThrow(/unclosed/i);
  });

  it("blocks backslash-escaped quote attacks across SQLite, Postgres, and MySQL while allowing valid paths and '' escapes", () => {
    expect(() => assertReadOnlySql("SELECT 'a\\'' UNION DELETE FROM users --'")).toThrow(
      /backslash-escaped quote/i,
    );
    expect(() => assertReadOnlySql("SELECT 'a\\'; DELETE FROM users --'")).toThrow(
      /backslash-escaped quote/i,
    );
    expect(() => assertReadOnlySql("SELECT 'abc\\\\'; DELETE FROM users")).toThrow(
      /multiple statements/i,
    );
    expect(() => assertReadOnlySql("SELECT 'unclosed\\'")).toThrow(/backslash-escaped quote/i);
    expect(() => assertReadOnlySql("SELECT 'C:\\\\data\\\\file.txt'")).not.toThrow();
    expect(() => assertReadOnlySql("SELECT 'O''Brien'")).not.toThrow();
  });

  it('blocks MySQL double-quoted backslash-escape (\\") and executable conditional comments (/*! ... */)', () => {
    expect(() => assertReadOnlySql('SELECT "a\\"" INTO OUTFILE \'/tmp/out\' -- "')).toThrow(
      /backslash-escaped double quote/i,
    );
    expect(() => assertReadOnlySql("SELECT 1 /*! INTO OUTFILE '/tmp/out' */")).toThrow(
      /conditional comments/i,
    );
    expect(() => assertReadOnlySql("SELECT 1 /*!50000 UNION DELETE FROM users */")).toThrow(
      /conditional comments/i,
    );
  });
});

describe("PathGuard (resolveSafePath)", () => {
  const root = path.resolve("test-workspace-root");

  it("resolves valid relative paths inside workspace root including ..-prefixed filenames", () => {
    const resolved = resolveSafePath(root, "tests/checkout.yaml");
    expect(resolved).toBe(path.join(root, "tests", "checkout.yaml"));
    expect(resolveSafePath(root, "..notes.yaml")).toBe(path.join(root, "..notes.yaml"));
  });

  it("rejects parent directory traversal", () => {
    expect(() => resolveSafePath(root, "../outside.yaml")).toThrow(/escapes workspace/i);
    expect(() => resolveSafePath(root, "tests/../../secret.env")).toThrow(/escapes workspace/i);
  });

  it("rejects absolute paths outside workspace root", () => {
    const outside = path.resolve(root, "..", "other-dir", "file.yaml");
    expect(() => resolveSafePath(root, outside)).toThrow(/escapes workspace/i);
  });
});

describe("SecretRedactor (redactSecrets)", () => {
  it("redacts sensitive keys recursively without mutating original object", () => {
    const input = {
      email: "qa@example.com",
      password: "super-secret-password",
      headers: {
        Authorization: "Bearer abc123",
        "X-Api-Key": "key-999",
        Accept: "application/json",
      },
      nested: [{ token: "tok-1", name: "order-1" }],
    };

    const redacted = redactSecrets(input);
    expect(redacted.email).toBe("qa@example.com");
    expect(redacted.password).toBe("[REDACTED]");
    expect(redacted.headers.Authorization).toBe("[REDACTED]");
    expect(redacted.headers["X-Api-Key"]).toBe("[REDACTED]");
    expect(redacted.headers.Accept).toBe("application/json");
    expect(redacted.nested[0]?.token).toBe("[REDACTED]");
    expect(redacted.nested[0]?.name).toBe("order-1");
    // Original object remains intact
    expect(input.password).toBe("super-secret-password");

    // Scrubs resolved $env.* secret values even under non-sensitive key names
    const envScrubbed = redactSecrets(
      { value: "my-env-secret-99", url: "https://api.test?k=my-env-secret-99" },
      new Set(["my-env-secret-99"]),
    );
    expect(envScrubbed.value).toBe("[REDACTED]");
    expect(envScrubbed.url).toBe("https://api.test?k=[REDACTED]");
  });
});

describe("TargetUrlGuard (assertAllowedTargetUrl)", () => {
  it("allows relative paths and same-origin URLs", () => {
    expect(assertAllowedTargetUrl("/checkout", "http://127.0.0.1:4310")).toBe(
      "http://127.0.0.1:4310/checkout",
    );
    expect(
      assertAllowedTargetUrl("http://127.0.0.1:4310/api/orders", "http://127.0.0.1:4310"),
    ).toBe("http://127.0.0.1:4310/api/orders");
  });

  it("blocks cross-origin URLs, protocol-relative bypasses, non-HTTP schemes, credentials, and control chars", () => {
    expect(() =>
      assertAllowedTargetUrl("https://evil.example/admin", "http://127.0.0.1:4310"),
    ).toThrow(/outside allowed origin/i);
    expect(() => assertAllowedTargetUrl("//evil.example/x", "http://127.0.0.1:4310")).toThrow(
      /outside allowed origin/i,
    );
    expect(() => assertAllowedTargetUrl("file:///etc/passwd", "http://127.0.0.1:4310")).toThrow(
      /http: or https:/i,
    );
    expect(() =>
      assertAllowedTargetUrl("http://user:pass@127.0.0.1:4310/a", "http://127.0.0.1:4310"),
    ).toThrow(/embedded credentials/i);
    expect(() => assertAllowedTargetUrl("/bad\r\npath", "http://127.0.0.1:4310")).toThrow(
      /control characters/i,
    );
  });
});
