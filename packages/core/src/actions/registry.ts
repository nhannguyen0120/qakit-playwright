import { z } from "zod";
import type { ActionDefinition, ActionSchemaMetadata } from "./types.js";

/**
 * Layered Action Registry enforcing strict Global + App-scoped isolation.
 */
export class ActionRegistry {
  private readonly actions = new Map<string, ActionDefinition>();
  private readonly schemaCache = new Map<string, ActionSchemaMetadata>();

  register(action: ActionDefinition): void {
    if (this.actions.has(action.id)) {
      throw new Error(
        `Action "${action.id}" is already registered. Hint: use unique namespaced IDs per domain or app.`,
      );
    }
    this.actions.set(action.id, action);
    this.schemaCache.delete(action.id);
  }

  registerMany(actions: readonly ActionDefinition[]): void {
    for (const action of actions) {
      this.register(action);
    }
  }

  getAll(): ActionDefinition[] {
    return Array.from(this.actions.values());
  }

  /**
   * Returns only Global actions plus actions explicitly scoped to `appId`.
   */
  getForApp(appId: string): ActionDefinition[] {
    return this.getAll().filter((action) => action.scope === "global" || action.scope === appId);
  }

  /**
   * Resolves a single action for `appId`, rejecting unknown or cross-app IDs.
   */
  resolve(appId: string, actionId: string): ActionDefinition {
    const action = this.actions.get(actionId);
    if (!action) {
      const available = this.getForApp(appId)
        .map((a) => a.id)
        .join(", ");
      throw new Error(
        `Unknown action "${actionId}". Available actions for app "${appId}": ${available || "(none)"}.`,
      );
    }
    if (action.scope !== "global" && action.scope !== appId) {
      throw new Error(
        `Action "${actionId}" belongs to app "${action.scope}" and is not available for app "${appId}". Hint: switch the test's "app" field or use a global/app-scoped action for "${appId}".`,
      );
    }
    return action;
  }

  /**
   * Exports cached JSON Schema metadata for Studio form generation and MCP tool discovery.
   */
  listSchemasForApp(appId: string): ActionSchemaMetadata[] {
    return this.getForApp(appId).map((action) => {
      let cached = this.schemaCache.get(action.id);
      if (!cached) {
        cached = {
          id: action.id,
          scope: action.scope,
          description: action.description,
          jsonSchema: z.toJSONSchema(action.inputSchema) as Record<string, unknown>,
        };
        this.schemaCache.set(action.id, cached);
      }
      return cached;
    });
  }
}
