export interface ResolutionScope {
  readonly data: Record<string, unknown>;
  readonly vars: Record<string, unknown>;
  readonly env?: Record<string, string | undefined>;
  /** Current row value when executing a data-driven `forEach` test iteration (`$row.*` or `$row`). */
  readonly row?: unknown;
  /** 0-based row index for data-driven `forEach` iterations (`$rowIndex`). */
  readonly rowIndex?: number;
  /** Optional collector recording resolved `$env.*` values for downstream secret scrubbing. */
  readonly collectedEnvSecrets?: Set<string>;
}

export interface StepLocation {
  readonly filePath: string;
  readonly stepIndex: number;
  readonly actionId: string;
}

const PATH_SEG = "[a-zA-Z0-9_]+(?:-[a-zA-Z0-9_]+)*";
const STANDALONE_REF = new RegExp(`^\\$(data|vars|env|row)\\.(${PATH_SEG}(?:\\.${PATH_SEG})*)$`);
const EMBEDDED_REF = new RegExp(`\\$(data|vars|env|row)\\.(${PATH_SEG}(?:\\.${PATH_SEG})*)`, "g");
const EMBEDDED_BARE_ROW = /\$row(?![a-zA-Z0-9_.])/g;
const SENSITIVE_KEY_RE = /(pass(word)?|secret|token|api[-_]?key|auth|cookie|credential)/i;

function maybeCollectSecret(
  scope: ResolutionScope,
  ns: "data" | "vars" | "env" | "row",
  dotPath: string,
  resolved: unknown,
): void {
  if (typeof resolved !== "string" || resolved.length === 0) return;
  if (ns === "env") {
    scope.collectedEnvSecrets?.add(resolved);
    return;
  }
  if ((ns === "data" || ns === "row") && SENSITIVE_KEY_RE.test(dotPath)) {
    scope.collectedEnvSecrets?.add(resolved);
  }
}

function lookupPath(
  root: unknown,
  namespace: "data" | "vars" | "env" | "row",
  dotPath: string,
  location: StepLocation,
): unknown {
  if (namespace === "env") {
    const envRoot = (root ?? {}) as Record<string, unknown>;
    if (!Object.hasOwn(envRoot, dotPath) || envRoot[dotPath] === undefined) {
      throw new Error(
        `Missing $env.${dotPath} in "${location.filePath}" at step #${location.stepIndex + 1} (${location.actionId}). Hint: set "${dotPath}" in your environment or qakit.config.ts environments.`,
      );
    }
    return envRoot[dotPath];
  }

  const parts = dotPath.split(".");
  let current: unknown = root;

  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== "object") {
      throw new Error(
        `Missing $${namespace}.${dotPath} in "${location.filePath}" at step #${location.stepIndex + 1} (${location.actionId}). Hint: define "${dotPath}" in your ${namespace === "data" ? "$data file" : namespace === "row" ? "forEach dataset row" : "previous step saveAs"}.`,
      );
    }
    if (!Object.hasOwn(current as object, part)) {
      throw new Error(
        `Missing $${namespace}.${dotPath} in "${location.filePath}" at step #${location.stepIndex + 1} (${location.actionId}). Hint: define "${dotPath}" in your ${namespace === "data" ? "$data file" : namespace === "row" ? "forEach dataset row" : "previous step saveAs"}.`,
      );
    }
    current = (current as Record<string, unknown>)[part];
  }

  return current;
}

function getNamespaceRoot(scope: ResolutionScope, ns: "data" | "vars" | "env" | "row"): unknown {
  if (ns === "data") return scope.data;
  if (ns === "vars") return scope.vars;
  if (ns === "row") return scope.row;
  return scope.env ?? process.env;
}

/**
 * Recursively resolves `$data.*`, `$vars.*`, `$env.*`, `$row.*`, `$row`, and `$rowIndex`
 * references inside step inputs. Preserves non-string types for standalone references.
 */
export function resolveTemplateValue(
  value: unknown,
  scope: ResolutionScope,
  location: StepLocation,
): unknown {
  if (typeof value === "string") {
    if (value === "$row") {
      if (scope.row === undefined) {
        throw new Error(
          `Missing $row in "${location.filePath}" at step #${location.stepIndex + 1} (${location.actionId}). Hint: add "forEach: $data.<array>" to this test case.`,
        );
      }
      return scope.row;
    }
    if (value === "$rowIndex") {
      if (scope.rowIndex === undefined) {
        throw new Error(
          `Missing $rowIndex in "${location.filePath}" at step #${location.stepIndex + 1} (${location.actionId}). Hint: add "forEach: $data.<array>" to this test case.`,
        );
      }
      return scope.rowIndex;
    }

    const standalone = STANDALONE_REF.exec(value);
    if (standalone) {
      const ns = standalone[1] as "data" | "vars" | "env" | "row";
      const dotPath = standalone[2]!;
      const resolved = lookupPath(getNamespaceRoot(scope, ns), ns, dotPath, location);
      maybeCollectSecret(scope, ns, dotPath, resolved);
      return resolved;
    }

    if (
      value.includes("$data.") ||
      value.includes("$vars.") ||
      value.includes("$env.") ||
      value.includes("$row")
    ) {
      let replaced = value.replace(EMBEDDED_REF, (_match, nsRaw: string, dotPath: string) => {
        const ns = nsRaw as "data" | "vars" | "env" | "row";
        const resolved = lookupPath(getNamespaceRoot(scope, ns), ns, dotPath, location);
        const asStr = String(resolved);
        maybeCollectSecret(scope, ns, dotPath, asStr);
        return asStr;
      });
      if (replaced.includes("$rowIndex")) {
        if (scope.rowIndex === undefined) {
          throw new Error(
            `Missing $rowIndex in "${location.filePath}" at step #${location.stepIndex + 1} (${location.actionId}). Hint: add "forEach: $data.<array>" to this test case.`,
          );
        }
        replaced = replaced.replaceAll("$rowIndex", String(scope.rowIndex));
      }
      if (EMBEDDED_BARE_ROW.test(replaced)) {
        EMBEDDED_BARE_ROW.lastIndex = 0;
        if (scope.row === undefined) {
          throw new Error(
            `Missing $row in "${location.filePath}" at step #${location.stepIndex + 1} (${location.actionId}). Hint: add "forEach: $data.<array>" to this test case.`,
          );
        }
        replaced = replaced.replace(EMBEDDED_BARE_ROW, String(scope.row));
      }
      return replaced;
    }

    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => resolveTemplateValue(item, scope, location));
  }

  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = resolveTemplateValue(v, scope, location);
    }
    return out;
  }

  return value;
}
