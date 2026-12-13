import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { tsImport } from "tsx/esm/api";
import { createBuiltinGlobalActions } from "./actions/builtins.js";
import { ActionRegistry } from "./actions/registry.js";
import type {
  ActionDefinition,
  CapabilityId,
  DbAdapter,
  DomainPack,
  QakitPlugin,
} from "./actions/types.js";
import { ReadOnlySqliteAdapter } from "./adapters/db-adapter.js";
import { type QakitLimits, validateLimitsConfig } from "./limits.js";
import { resolveSafePath } from "./security/path-guard.js";

export interface BrowserContextConfig {
  readonly ignoreHTTPSErrors?: boolean;
  readonly viewport?: { readonly width: number; readonly height: number };
  readonly locale?: string;
  readonly timezoneId?: string;
  readonly storageStatePath?: string;
}

export interface AppTargetConfig {
  readonly baseUrl: string;
  readonly description?: string;
  readonly capabilities?: readonly CapabilityId[];
  readonly context?: BrowserContextConfig;
  readonly db?: {
    readonly type: "sqlite";
    readonly path: string;
  };
  readonly createDbAdapter?: () => DbAdapter;
}

export interface EnvironmentOverride {
  readonly env?: Record<string, string>;
  readonly apps?: Record<string, Partial<AppTargetConfig>>;
}

export interface QakitConfig {
  readonly workspaceRoot?: string;
  readonly apps: Record<string, AppTargetConfig>;
  readonly environments?: Record<string, EnvironmentOverride>;
  readonly plugins?: readonly QakitPlugin[];
  readonly domainPacks?: readonly DomainPack[];
  readonly actions?: readonly ActionDefinition[];
  readonly limits?: QakitLimits;
}

export function defineDomainPack(pack: DomainPack): DomainPack {
  return pack;
}

export interface LoadedQakitRuntime {
  readonly configPath: string;
  readonly workspaceRoot: string;
  readonly config: QakitConfig;
  readonly registry: ActionRegistry;
  resolveAppConfig(appId: string, envName?: string): AppTargetConfig | undefined;
  resolveEnvVars(envName?: string): Record<string, string | undefined>;
  createDbAdapterForApp(appId: string, envName?: string): DbAdapter | undefined;
}

export function defineConfig(config: QakitConfig): QakitConfig {
  if (!config.apps || Object.keys(config.apps).length === 0) {
    throw new Error(
      'Invalid qakit config: "apps" must define at least one target app. Hint: add an app entry with baseUrl.',
    );
  }
  return config;
}

/**
 * Parses a `.env` file into key-value pairs (supports quotes, ignores comments/blank lines).
 */
export function parseDotEnv(content: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key)) continue;
    let val = line.slice(eq + 1).trim();
    if (val.length >= 2 && val.startsWith('"') && val.endsWith('"')) {
      try {
        val = JSON.parse(val) as string;
      } catch {
        val = val.slice(1, -1);
      }
    } else if (val.length >= 2 && val.startsWith("'") && val.endsWith("'")) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const VALID_ENV_NAME_RE = /^[a-zA-Z0-9_-]+$/;

export function loadWorkspaceDotEnv(
  workspaceRoot: string,
  envName?: string,
): Record<string, string> {
  if (envName !== undefined && !VALID_ENV_NAME_RE.test(envName)) {
    throw new Error(
      `Invalid environment name "${envName}". Hint: environment names may only contain letters, numbers, hyphens, and underscores.`,
    );
  }
  const merged: Record<string, string> = {};
  const candidates = [".env", ...(envName ? [`.env.${envName}`] : [])];
  for (const file of candidates) {
    const full = resolveSafePath(workspaceRoot, file);
    try {
      const content = fs.readFileSync(full, "utf8");
      Object.assign(merged, parseDotEnv(content));
    } catch {
      // Optional .env file
    }
  }
  return merged;
}

export function createRuntimeFromConfig(
  config: QakitConfig,
  configPath: string,
): LoadedQakitRuntime {
  const workspaceRoot = config.workspaceRoot
    ? path.resolve(path.dirname(configPath), config.workspaceRoot)
    : path.dirname(configPath);
  validateLimitsConfig(config.limits);

  const registry = new ActionRegistry();
  registry.registerMany(createBuiltinGlobalActions());
  if (config.plugins) {
    for (const plugin of config.plugins) {
      registry.registerMany(plugin.actions);
    }
  }
  if (config.domainPacks) {
    for (const pack of config.domainPacks) {
      registry.registerDomainPack(pack);
    }
  }
  if (config.actions) {
    registry.registerMany(config.actions);
  }
  for (const [appId, appCfg] of Object.entries(config.apps)) {
    if (appCfg.capabilities) {
      registry.configureAppCapabilities(appId, appCfg.capabilities);
    }
  }

  const resolveAppConfig = (appId: string, envName?: string): AppTargetConfig | undefined => {
    const base = config.apps[appId];
    if (!base) return undefined;
    if (!envName) return base;
    const envCfg = config.environments?.[envName];
    if (!envCfg) {
      const knownEnvs = Object.keys(config.environments ?? {}).join(", ");
      throw new Error(
        `Unknown environment "${envName}". Known environments: ${knownEnvs || "(none)"}. Hint: define "${envName}" under "environments" in qakit.config.ts.`,
      );
    }
    const override = envCfg.apps?.[appId];
    if (!override) return base;
    return {
      ...base,
      ...override,
      context: override.context ? { ...base.context, ...override.context } : base.context,
    };
  };

  const resolveEnvVars = (envName?: string): Record<string, string | undefined> => {
    if (!envName) {
      const dotEnvVars = loadWorkspaceDotEnv(workspaceRoot);
      return { ...dotEnvVars, ...process.env };
    }
    const envCfg = config.environments?.[envName];
    if (!envCfg) {
      const knownEnvs = Object.keys(config.environments ?? {}).join(", ");
      throw new Error(
        `Unknown environment "${envName}". Known environments: ${knownEnvs || "(none)"}. Hint: define "${envName}" under "environments" in qakit.config.ts.`,
      );
    }
    const dotEnvVars = loadWorkspaceDotEnv(workspaceRoot, envName);
    return { ...dotEnvVars, ...process.env, ...(envCfg.env ?? {}) };
  };

  return {
    configPath,
    workspaceRoot,
    config,
    registry,
    resolveAppConfig,
    resolveEnvVars,
    createDbAdapterForApp(appId: string, envName?: string): DbAdapter | undefined {
      const appCfg = resolveAppConfig(appId, envName);
      if (!appCfg) return undefined;
      if (appCfg.createDbAdapter) return appCfg.createDbAdapter();
      if (appCfg.db?.type === "sqlite") {
        const safeDbPath = resolveSafePath(workspaceRoot, appCfg.db.path);
        return new ReadOnlySqliteAdapter(safeDbPath);
      }
      return undefined;
    },
  };
}

export async function loadQakitConfig(configPath: string): Promise<LoadedQakitRuntime> {
  const absolutePath = path.resolve(configPath);
  const mod = (await tsImport(pathToFileURL(absolutePath).href, import.meta.url)) as Record<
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

  const config = defineConfig(exported as QakitConfig);
  return createRuntimeFromConfig(config, absolutePath);
}
