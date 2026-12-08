import { createApiGlobalActions } from "./builtins-api.js";
import { createDbGlobalActions } from "./builtins-db.js";
import { createUiGlobalActions } from "./builtins-ui.js";
import type { ActionDefinition } from "./types.js";

/**
 * Full set of built-in Global Actions across Playwright UI, Playwright API, and Read-Only DB.
 */
export function createBuiltinGlobalActions(): ActionDefinition[] {
  return [...createUiGlobalActions(), ...createApiGlobalActions(), ...createDbGlobalActions()];
}
