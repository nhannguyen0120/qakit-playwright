import { QakitError } from "./errors.js";

export interface QakitLimits {
  readonly db?: {
    readonly maxRows?: number;
  };
  readonly perf?: {
    readonly k6?: {
      readonly maxVus?: number;
      readonly maxDurationSec?: number;
      readonly maxRps?: number;
    };
  };
  readonly security?: {
    readonly nuclei?: {
      readonly maxRateLimit?: number;
      readonly allowTags?: readonly string[];
    };
  };
  readonly mobile?: {
    readonly executeAllowlist?: readonly string[];
    readonly hubHosts?: readonly string[];
  };
  readonly allowForMcp?: boolean;
}

export interface ResolvedLimits {
  readonly db: {
    readonly maxRows: number;
  };
  readonly perf: {
    readonly k6: {
      readonly maxVus: number;
      readonly maxDurationSec: number;
      readonly maxRps: number;
    };
  };
  readonly security: {
    readonly nuclei: {
      readonly maxRateLimit: number;
      readonly allowTags: readonly string[];
    };
  };
  readonly mobile: {
    readonly executeAllowlist: readonly string[];
    readonly hubHosts: readonly string[];
  };
}

export const HARD_LIMIT_CAPS = {
  dbMaxRows: 100_000,
  k6MaxVus: 5_000,
  k6MaxDurationSec: 3_600,
  k6MaxRps: 5_000,
  nucleiMaxRateLimit: 500,
} as const;

export const DEFAULT_LIMITS: ResolvedLimits = {
  db: { maxRows: 500 },
  perf: {
    k6: {
      maxVus: 50,
      maxDurationSec: 120,
      maxRps: 200,
    },
  },
  security: {
    nuclei: {
      maxRateLimit: 50,
      allowTags: [],
    },
  },
  mobile: {
    executeAllowlist: [],
    hubHosts: [],
  },
};

export const NEVER_UNLOCKABLE_NUCLEI_TAGS: ReadonlySet<string> = new Set([
  "dos",
  "rce",
  "sqli",
  "takeover",
  "exploit",
  "intrusive",
]);

function assertCap(value: number | undefined, hardCap: number, path: string): void {
  if (value === undefined) return;
  if (!Number.isFinite(value) || value < 1 || value > hardCap) {
    throw new QakitError({
      code: "CONFIG_ERROR",
      message: `Invalid limit "${path}" (${value}). Must be between 1 and hard cap ${hardCap}.`,
      hint: `Set ${path} <= ${hardCap} in qakit.config.ts.`,
    });
  }
}

export function validateLimitsConfig(limits: QakitLimits | undefined): void {
  if (!limits) return;
  assertCap(limits.db?.maxRows, HARD_LIMIT_CAPS.dbMaxRows, "limits.db.maxRows");
  assertCap(limits.perf?.k6?.maxVus, HARD_LIMIT_CAPS.k6MaxVus, "limits.perf.k6.maxVus");
  assertCap(
    limits.perf?.k6?.maxDurationSec,
    HARD_LIMIT_CAPS.k6MaxDurationSec,
    "limits.perf.k6.maxDurationSec",
  );
  assertCap(limits.perf?.k6?.maxRps, HARD_LIMIT_CAPS.k6MaxRps, "limits.perf.k6.maxRps");
  assertCap(
    limits.security?.nuclei?.maxRateLimit,
    HARD_LIMIT_CAPS.nucleiMaxRateLimit,
    "limits.security.nuclei.maxRateLimit",
  );

  for (const rawTag of limits.security?.nuclei?.allowTags ?? []) {
    const tag = rawTag.trim().toLowerCase();
    if (NEVER_UNLOCKABLE_NUCLEI_TAGS.has(tag)) {
      throw new QakitError({
        code: "SECURITY_ERROR",
        message: `Nuclei tag "${tag}" in limits.security.nuclei.allowTags is permanently blocked.`,
        hint: `Remove "${tag}" from limits.security.nuclei.allowTags (dos, rce, sqli, takeover, exploit, intrusive are never unlockable).`,
      });
    }
  }
}

export function resolveLimits(
  limits: QakitLimits | undefined,
  opts: { origin?: "cli" | "studio" | "mcp" } = {},
): ResolvedLimits {
  validateLimitsConfig(limits);
  if (opts.origin === "mcp" && !limits?.allowForMcp) {
    return DEFAULT_LIMITS;
  }
  return {
    db: {
      maxRows: limits?.db?.maxRows ?? DEFAULT_LIMITS.db.maxRows,
    },
    perf: {
      k6: {
        maxVus: limits?.perf?.k6?.maxVus ?? DEFAULT_LIMITS.perf.k6.maxVus,
        maxDurationSec: limits?.perf?.k6?.maxDurationSec ?? DEFAULT_LIMITS.perf.k6.maxDurationSec,
        maxRps: limits?.perf?.k6?.maxRps ?? DEFAULT_LIMITS.perf.k6.maxRps,
      },
    },
    security: {
      nuclei: {
        maxRateLimit:
          limits?.security?.nuclei?.maxRateLimit ?? DEFAULT_LIMITS.security.nuclei.maxRateLimit,
        allowTags: [...(limits?.security?.nuclei?.allowTags ?? [])].map((t) =>
          t.trim().toLowerCase(),
        ),
      },
    },
    mobile: {
      executeAllowlist: [...(limits?.mobile?.executeAllowlist ?? [])],
      hubHosts: [...(limits?.mobile?.hubHosts ?? [])],
    },
  };
}
