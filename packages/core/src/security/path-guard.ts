import path from "node:path";

/**
 * Resolves `targetPath` relative to `workspaceRoot` and throws if the resolved
 * path escapes `workspaceRoot` (prevents path traversal from YAML or MCP).
 */
export function resolveSafePath(workspaceRoot: string, targetPath: string): string {
  const root = path.resolve(workspaceRoot);
  const resolved = path.resolve(root, targetPath);
  const relative = path.relative(root, resolved);

  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw new Error(
      `Path security error: "${targetPath}" escapes workspace root "${root}". Hint: use a path inside the configured workspace.`,
    );
  }

  return resolved;
}
