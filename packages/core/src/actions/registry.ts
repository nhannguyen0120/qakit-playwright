import { z } from "zod";
import type { ActionDefinition, ActionSchemaMetadata, CapabilityId, DomainPack } from "./types.js";

export function inferActionCapability(
  action: Pick<ActionDefinition, "id" | "capability">,
): CapabilityId {
  if (action.capability) return action.capability;
  if (action.id.startsWith("ui.")) return "ui";
  if (action.id.startsWith("api.")) return "api";
  if (action.id.startsWith("db.")) return "db";
  if (action.id.startsWith("mobile.")) return "mobile";
  if (action.id.startsWith("perf.")) return "perf";
  if (action.id.startsWith("security.")) return "security";
  return "domain";
}

/**
 * Layered Action Registry enforcing strict Global + App-scoped isolation,
 * per-App capability filtering, and Domain Pack defaults/presets without cross-app cache leakage.
 */
export class ActionRegistry {
  private readonly actions = new Map<string, ActionDefinition>();
  private readonly baseJsonSchemaCache = new Map<string, Record<string, unknown>>();
  private readonly appSchemaCache = new Map<string, ActionSchemaMetadata[]>();
  private readonly appCapabilities = new Map<string, ReadonlySet<CapabilityId>>();
  private readonly domainPacks: DomainPack[] = [];

  register(action: ActionDefinition): void {
    if (this.actions.has(action.id)) {
      throw new Error(
        `Action "${action.id}" is already registered. Hint: use unique namespaced IDs per domain or app.`,
      );
    }
    this.actions.set(action.id, action);
    this.baseJsonSchemaCache.delete(action.id);
    this.appSchemaCache.clear();
  }

  registerMany(actions: readonly ActionDefinition[]): void {
    for (const action of actions) {
      this.register(action);
    }
  }

  configureAppCapabilities(appId: string, capabilities?: readonly CapabilityId[]): void {
    if (!capabilities || capabilities.length === 0) {
      this.appCapabilities.delete(appId);
    } else {
      this.appCapabilities.set(appId, new Set(capabilities));
    }
    this.appSchemaCache.clear();
  }

  registerDomainPack(pack: DomainPack): void {
    this.domainPacks.push(pack);
    if (pack.actions && pack.actions.length > 0) {
      this.registerMany(pack.actions);
    }
    if (
      pack.appId &&
      pack.capabilities &&
      pack.capabilities.length > 0 &&
      !this.appCapabilities.has(pack.appId)
    ) {
      this.configureAppCapabilities(pack.appId, pack.capabilities);
    }
    this.appSchemaCache.clear();
  }

  getDomainPacksForApp(appId: string): DomainPack[] {
    const globalPacks = this.domainPacks.filter((p) => !p.appId);
    const appPacks = this.domainPacks.filter((p) => p.appId === appId);
    return [...globalPacks, ...appPacks];
  }

  getDefaultWith(appId: string, actionId: string): Record<string, unknown> | undefined {
    const packs = this.getDomainPacksForApp(appId);
    let merged: Record<string, unknown> | undefined;
    for (const pack of packs) {
      const defaults = pack.defaultWith?.[actionId];
      if (defaults) {
        merged = { ...(merged ?? {}), ...defaults };
      }
    }
    return merged;
  }

  getPresets(
    appId: string,
    action: ActionDefinition,
  ): Readonly<Record<string, Record<string, unknown>>> | undefined {
    const packs = this.getDomainPacksForApp(appId);
    let merged: Record<string, Record<string, unknown>> | undefined = action.presets
      ? { ...action.presets }
      : undefined;
    for (const pack of packs) {
      const packPresets = pack.presets?.[action.id];
      if (packPresets) {
        merged = { ...(merged ?? {}), ...packPresets };
      }
    }
    return merged;
  }

  getAll(): ActionDefinition[] {
    return Array.from(this.actions.values());
  }

  isCapabilityAllowed(appId: string, capability: CapabilityId): boolean {
    const allowed = this.appCapabilities.get(appId);
    if (!allowed) return true;
    return allowed.has(capability);
  }

  /**
   * Returns only Global actions plus actions explicitly scoped to `appId`,
   * filtered by `app.capabilities` when configured.
   */
  getForApp(appId: string): ActionDefinition[] {
    return this.getAll().filter((action) => {
      if (action.scope !== "global" && action.scope !== appId) return false;
      return this.isCapabilityAllowed(appId, inferActionCapability(action));
    });
  }

  /**
   * Resolves a single action for `appId`, rejecting unknown, cross-app, or disabled-capability IDs.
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
    const cap = inferActionCapability(action);
    if (!this.isCapabilityAllowed(appId, cap)) {
      throw new Error(
        `Action "${actionId}" requires capability "${cap}", which is disabled for app "${appId}". Hint: enable "${cap}" in app capabilities in qakit.config.ts.`,
      );
    }
    return action;
  }

  /**
   * Exports per-App JSON Schema metadata for Studio form generation and MCP tool discovery.
   */
  listSchemasForApp(appId: string): ActionSchemaMetadata[] {
    const cachedList = this.appSchemaCache.get(appId);
    if (cachedList) return cachedList;

    const list = this.getForApp(appId).map((action) => {
      let jsonSchema = this.baseJsonSchemaCache.get(action.id);
      if (!jsonSchema) {
        jsonSchema = z.toJSONSchema(action.inputSchema) as Record<string, unknown>;
        this.baseJsonSchemaCache.set(action.id, jsonSchema);
      }
      const capability = inferActionCapability(action);
      const presets = this.getPresets(appId, action);
      const defaultWith = this.getDefaultWith(appId, action.id);
      return {
        id: action.id,
        scope: action.scope,
        capability,
        label: action.label ?? action.id,
        riskLevel:
          action.riskLevel ??
          (capability === "perf" || capability === "security" ? "active" : "safe"),
        description: action.description,
        ...(presets ? { presets } : {}),
        ...(defaultWith ? { defaultWith } : {}),
        jsonSchema,
      };
    });
    this.appSchemaCache.set(appId, list);
    return list;
  }
}
