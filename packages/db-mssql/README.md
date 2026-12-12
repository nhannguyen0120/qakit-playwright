# @qakit-pw/db-mssql

Strictly **read-only Microsoft SQL Server (MSSQL)** database adapter for `qakit`.

- Enforces `assertReadOnlySql()` before sending any SQL query.
- Sets `readOnlyIntent: true` and `requestTimeout` on connections.
- Caps returned rows (`maxRows`, default `1000`) and supports `@p1`, `@p2` positional parameter binding.
