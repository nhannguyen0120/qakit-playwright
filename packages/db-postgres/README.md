# `@qakit-pw/db-postgres`

Strictly **read-only PostgreSQL adapter** for `@qakit-pw/core` test assertions.

Enforces both client-side read-only SQL validation (`assertReadOnlySql`) and PostgreSQL session/transaction read-only enforcement (`default_transaction_read_only=on` + `BEGIN TRANSACTION READ ONLY`).

See the [qakit documentation](https://github.com/nhannguyen0120/qakit-playwright#readme). License: **Apache-2.0**.
