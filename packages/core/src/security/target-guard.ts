import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

function hasControlChars(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/**
 * Resolves `target` against `allowedBaseUrl` and enforces strict same-origin HTTP(S)
 * allowlisting with no embedded credentials or control characters.
 */
export function assertAllowedTargetUrl(target: string, allowedBaseUrl: string): string {
  if (typeof target !== "string" || target.trim().length === 0) {
    throw new Error("Target URL guard: target URL cannot be empty.");
  }
  if (hasControlChars(target) || hasControlChars(allowedBaseUrl)) {
    throw new Error("Target URL guard: control characters are not allowed in URLs.");
  }

  let base: URL;
  try {
    base = new URL(allowedBaseUrl);
  } catch {
    throw new Error(`Target URL guard: invalid allowedBaseUrl "${allowedBaseUrl}".`);
  }
  if (base.protocol !== "http:" && base.protocol !== "https:") {
    throw new Error(
      `Target URL guard: allowedBaseUrl must use http: or https: (got "${base.protocol}").`,
    );
  }
  if (base.username || base.password) {
    throw new Error("Target URL guard: embedded credentials are not allowed in allowedBaseUrl.");
  }

  let resolved: URL;
  try {
    resolved = new URL(target.trim(), base);
  } catch {
    throw new Error(`Target URL guard: invalid target URL "${target}".`);
  }
  if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
    throw new Error(
      `Target URL guard: target URL must use http: or https: (got "${resolved.protocol}").`,
    );
  }
  if (resolved.username || resolved.password) {
    throw new Error("Target URL guard: embedded credentials are not allowed in target URL.");
  }
  if (resolved.origin !== base.origin) {
    throw new Error(
      `Target URL guard: target origin "${resolved.origin}" is outside allowed origin "${base.origin}". Configure the app in qakit.config.ts before targeting it.`,
    );
  }

  return resolved.toString();
}

/**
 * Checks whether an optional external CLI binary (e.g. `k6`, `nuclei`, `appium`)
 * is available on PATH without leaking host paths or throwing.
 */
export async function checkCommandAvailable(command: string): Promise<boolean> {
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(command)) return false;
  try {
    await execFileAsync(command, ["--version"], {
      shell: false,
      timeout: 3000,
      windowsHide: true,
    });
    return true;
  } catch {
    return false;
  }
}
