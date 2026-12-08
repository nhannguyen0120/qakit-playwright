import path from "node:path";
import { pathToFileURL } from "node:url";
import { tsImport } from "tsx/esm/api";
import { resolveSafePath } from "../security/path-guard.js";

/**
 * Loads a `.js`, `.mjs`, or `.ts` test data module from inside the workspace.
 * Supports exporting either a plain object or a sync/async factory function.
 */
export async function loadDataModule(
  workspaceRoot: string,
  dataFilePath: string,
  relativeToFile?: string,
): Promise<Record<string, unknown>> {
  const candidate = relativeToFile
    ? path.resolve(path.dirname(relativeToFile), dataFilePath)
    : dataFilePath;
  const safePath = resolveSafePath(workspaceRoot, candidate);

  const mod = (await tsImport(pathToFileURL(safePath).href, import.meta.url)) as Record<
    string,
    unknown
  >;
  let exported: unknown = mod;
  while (
    exported &&
    typeof exported === "object" &&
    !Array.isArray(exported) &&
    "default" in exported
  ) {
    exported = (exported as { default: unknown }).default;
  }
  const resolved = typeof exported === "function" ? await exported() : exported;

  if (!resolved || typeof resolved !== "object" || Array.isArray(resolved)) {
    throw new Error(
      `Invalid $data module "${safePath}": default export must be an object or a function returning an object. Hint: export default { ... } or export default () => ({ ... }).`,
    );
  }

  return resolved as Record<string, unknown>;
}
