import type { z } from "zod";
import type { ActionDefinition } from "./types.js";

/**
 * Type-safe helper for authoring Global or App-scoped actions.
 */
export function defineAction<TInputSchema extends z.ZodType, TOutput = unknown>(
  def: ActionDefinition<TInputSchema, TOutput>,
): ActionDefinition<TInputSchema, TOutput> {
  if (!def.id || !/^[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(def.id)) {
    throw new Error(
      `Invalid action id "${def.id}". Hint: use namespaced format "<domainOrApp>.<verb>" (e.g. "ui.click" or "storefront.login").`,
    );
  }
  if (!def.scope?.trim()) {
    throw new Error(
      `Invalid scope for action "${def.id}". Hint: set scope to "global" or a target appId.`,
    );
  }
  return def;
}
