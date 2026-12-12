# @qakit-pw/db-oracle

Strictly **read-only Oracle Database** adapter for `qakit` using `oracledb` Pure JS **Thin mode** (zero Oracle Instant Client binary required).

- Enforces `assertReadOnlySql()` before sending any SQL query.
- Runs `SET TRANSACTION READ ONLY` and sets `callTimeout` + `maxRows` caps.
