# @qakit-pw/db-mongodb

Strictly **read-only MongoDB** adapter for `qakit`.

- Allowlists only `find`, `countDocuments`, and `aggregate` operations.
- Recursively blocks `$out`, `$merge`, `$where`, `$function`, and `$accumulator` operators.
- Enforces `maxTimeMS` query timeouts and `.limit(maxRows)` / `$limit` caps.
