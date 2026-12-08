const SENSITIVE_KEY_PATTERN =
  /(password|passwd|passphrase|^pass$|[_-]pass$|secret|token|api[-_]?key|authorization|cookie|private[-_]?key|credential)/i;

const REDACTED = "[REDACTED]";

function scrubString(text: string, secretValues?: ReadonlySet<string>): string {
  if (!secretValues || secretValues.size === 0) return text;
  let result = text;
  for (const secret of secretValues) {
    if (secret.length >= 3 && result.includes(secret)) {
      result = result.replaceAll(secret, REDACTED);
    }
  }
  return result;
}

/**
 * Deeply clones plain objects/arrays while redacting sensitive key values
 * AND optionally scrubbing any resolved `$env.*` secret values regardless of key name.
 */
export function redactSecrets<T>(value: T, secretValues?: ReadonlySet<string>): T {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === "string") {
    return scrubString(value, secretValues) as unknown as T;
  }

  if (typeof value !== "object") {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item, secretValues)) as unknown as T;
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = REDACTED;
    } else {
      out[key] = redactSecrets(val, secretValues);
    }
  }
  return out as T;
}
