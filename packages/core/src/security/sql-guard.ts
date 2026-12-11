const FORBIDDEN_WRITE_KEYWORDS =
  /\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|CREATE|REPLACE|ATTACH|DETACH|VACUUM|REINDEX|PRAGMA|GRANT|REVOKE|MERGE|COPY|EXEC|EXECUTE|LOAD|SET|CALL|OUTFILE|DUMPFILE)\b/i;

const ALLOWED_LEADING_KEYWORDS = /^(SELECT|WITH|EXPLAIN)\b/i;

/**
 * Strips SQL comments (--, #, block comments), single-quoted strings,
 * PostgreSQL $$...$$ dollar-quoted strings, and quoted identifiers
 * ("...", `...`, [...]) while rejecting unclosed constructs.
 */
function stripCommentsAndStrings(sql: string): string {
  let out = "";
  let i = 0;
  const len = sql.length;

  while (i < len) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Single-line comment: -- ... \n or MySQL # ... \n
    if ((ch === "-" && next === "-") || ch === "#") {
      i += ch === "#" ? 1 : 2;
      while (i < len && sql[i] !== "\n") i++;
      out += " ";
      continue;
    }

    // Block comment: /* ... */ (fail-closed on MySQL executable conditional comments /*! ... */)
    if (ch === "/" && next === "*") {
      if (sql[i + 2] === "!") {
        throw new Error(
          "Read-only SQL guard: MySQL conditional comments (/*! ... */) are not allowed.",
        );
      }
      i += 2;
      let closed = false;
      while (i < len) {
        if (sql[i] === "*" && sql[i + 1] === "/") {
          i += 2;
          closed = true;
          break;
        }
        i++;
      }
      if (!closed) {
        throw new Error("Read-only SQL guard: unclosed block comment detected.");
      }
      out += " ";
      continue;
    }

    // PostgreSQL dollar-quoted string: $$...$$ or $tag$...$tag$
    if (ch === "$") {
      const rest = sql.slice(i);
      const tagMatch = /^(\$[a-zA-Z0-9_]*\$)/.exec(rest);
      if (tagMatch) {
        const tag = tagMatch[1]!;
        const endIdx = sql.indexOf(tag, i + tag.length);
        if (endIdx === -1) {
          throw new Error("Read-only SQL guard: unclosed dollar-quoted string detected.");
        }
        i = endIdx + tag.length;
        out += "''";
        continue;
      }
    }

    // Single-quoted string literal ('...' with '' escape; reject \' to prevent cross-dialect parser differentials)
    if (ch === "'") {
      i++;
      let closed = false;
      while (i < len) {
        if (sql[i] === "\\") {
          if (sql[i + 1] === "\\") {
            i += 2;
            continue;
          }
          if (sql[i + 1] === "'") {
            throw new Error(
              "Read-only SQL guard: backslash-escaped quote (\\') is not allowed; use standard SQL '' escaping or parameterized queries.",
            );
          }
        }
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
          continue;
        }
        if (sql[i] === "'") {
          i++;
          closed = true;
          break;
        }
        i++;
      }
      if (!closed) {
        throw new Error("Read-only SQL guard: unclosed string literal detected.");
      }
      out += "''";
      continue;
    }

    // Double-quoted or backtick-quoted identifier ("..." or `...`)
    if (ch === '"' || ch === "`") {
      const quote = ch;
      i++;
      let closed = false;
      while (i < len) {
        if (quote === '"' && sql[i] === "\\") {
          if (sql[i + 1] === "\\") {
            i += 2;
            continue;
          }
          if (sql[i + 1] === '"') {
            throw new Error(
              'Read-only SQL guard: backslash-escaped double quote (\\") is not allowed; use standard SQL quoting or parameterized queries.',
            );
          }
        }
        if (sql[i] === quote && sql[i + 1] === quote) {
          i += 2;
          continue;
        }
        if (sql[i] === quote) {
          i++;
          closed = true;
          break;
        }
        i++;
      }
      if (!closed) {
        throw new Error("Read-only SQL guard: unclosed quoted identifier detected.");
      }
      out += " id ";
      continue;
    }

    // Bracket-quoted identifier ([...])
    if (ch === "[") {
      i++;
      let closed = false;
      while (i < len) {
        if (sql[i] === "]") {
          i++;
          closed = true;
          break;
        }
        i++;
      }
      if (!closed) {
        throw new Error("Read-only SQL guard: unclosed bracket identifier detected.");
      }
      out += " id ";
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

/**
 * Enforces strict read-only single-statement SQL execution.
 */
export function assertReadOnlySql(sql: string): void {
  const sanitized = stripCommentsAndStrings(sql).trim();
  if (!sanitized) {
    throw new Error("Read-only SQL guard: query cannot be empty.");
  }

  const withoutTrailingSemi = sanitized.endsWith(";") ? sanitized.slice(0, -1).trim() : sanitized;

  if (withoutTrailingSemi.includes(";")) {
    throw new Error(
      "Read-only SQL guard: multiple statements are not allowed. Use a single SELECT query.",
    );
  }

  if (!ALLOWED_LEADING_KEYWORDS.test(withoutTrailingSemi)) {
    throw new Error("Read-only SQL guard: only SELECT, WITH, or EXPLAIN queries are allowed.");
  }

  const match = FORBIDDEN_WRITE_KEYWORDS.exec(withoutTrailingSemi);
  if (match) {
    throw new Error(`Read-only SQL guard: forbidden write keyword "${match[0]}" detected.`);
  }
}
