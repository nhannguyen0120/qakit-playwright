import { z } from "zod";

export const YamlStepSchema = z.object({
  name: z.string().min(1).optional(),
  action: z
    .string()
    .regex(
      /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/,
      'Action must use namespaced format "<domainOrApp>.<verb>" (e.g. "ui.click")',
    ),
  with: z.record(z.string(), z.unknown()).optional().default({}),
  saveAs: z
    .string()
    .regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/, "saveAs must be a valid variable identifier")
    .optional(),
  timeoutMs: z.number().int().positive().max(600_000).optional(),
  retry: z.number().int().min(0).max(5).optional(),
  retryDelayMs: z.number().int().min(0).max(30_000).optional(),
  continueOnError: z.boolean().optional(),
  disabled: z.boolean().optional(),
});

const FOR_EACH_REF =
  /^\$data\.[a-zA-Z0-9_]+(?:-[a-zA-Z0-9_]+)*(?:\.[a-zA-Z0-9_]+(?:-[a-zA-Z0-9_]+)*)*$/;

export const YamlTestCaseSchema = z.object({
  name: z.string().min(1, "Test case name is required"),
  app: z.string().min(1, "Target app ID is required"),
  description: z.string().optional(),
  data: z.string().min(1).optional(),
  forEach: z
    .string()
    .regex(FOR_EACH_REF, 'forEach must reference a $data array (e.g. "$data.users")')
    .optional(),
  tags: z.array(z.string().min(1)).optional().default([]),
  skip: z.boolean().optional(),
  beforeSteps: z.array(YamlStepSchema).optional().default([]),
  steps: z.array(YamlStepSchema).min(1, "Test case must contain at least one step"),
  afterSteps: z.array(YamlStepSchema).optional().default([]),
});

export const YamlNestedCaseSchema = z.object({
  name: z.string().min(1, "Case name is required"),
  app: z.string().min(1).optional(),
  description: z.string().optional(),
  data: z.string().min(1).optional(),
  forEach: z
    .string()
    .regex(FOR_EACH_REF, 'forEach must reference a $data array (e.g. "$data.users")')
    .optional(),
  tags: z.array(z.string().min(1)).optional().default([]),
  skip: z.boolean().optional(),
  beforeSteps: z.array(YamlStepSchema).optional().default([]),
  steps: z.array(YamlStepSchema).min(1, "Case must contain at least one step"),
  afterSteps: z.array(YamlStepSchema).optional().default([]),
});

export const YamlMultiCaseAssetSchema = z.object({
  name: z.string().min(1, "Test asset name is required"),
  app: z.string().min(1, "Target app ID is required"),
  description: z.string().optional(),
  data: z.string().min(1).optional(),
  tags: z.array(z.string().min(1)).optional().default([]),
  skip: z.boolean().optional(),
  beforeSteps: z.array(YamlStepSchema).optional().default([]),
  afterSteps: z.array(YamlStepSchema).optional().default([]),
  cases: z.array(YamlNestedCaseSchema).min(1, "Test asset must contain at least one case"),
});

/**
 * Supports both single-test YAML (`steps: [...]`) and multi-case YAML assets (`cases: [...]`).
 */
export const YamlTestAssetSchema = z.union([YamlTestCaseSchema, YamlMultiCaseAssetSchema]);

export const JsonTestSuiteSchema = z.object({
  name: z.string().min(1, "Suite name is required"),
  description: z.string().optional(),
  /** Optional setup YAML file executed once before suite workers start (e.g. auth storageState). */
  setup: z.string().min(1).optional(),
  /** Optional teardown YAML file executed once after all suite workers finish. */
  teardown: z.string().min(1).optional(),
  tests: z.array(z.string().min(1)).min(1, "Suite must reference at least one YAML test file"),
  tags: z.array(z.string().min(1)).optional().default([]),
  workers: z.number().int().min(1).max(32).optional().default(1),
  retries: z.number().int().min(0).max(5).optional().default(0),
  stopOnFailure: z.boolean().optional().default(false),
});

export type YamlStep = z.infer<typeof YamlStepSchema>;
export type YamlTestCase = z.infer<typeof YamlTestCaseSchema>;
export type YamlNestedCase = z.infer<typeof YamlNestedCaseSchema>;
export type YamlMultiCaseAsset = z.infer<typeof YamlMultiCaseAssetSchema>;
export type YamlTestAsset = z.infer<typeof YamlTestAssetSchema>;
export type JsonTestSuite = z.infer<typeof JsonTestSuiteSchema>;

export function isMultiCaseAsset(asset: YamlTestAsset): asset is YamlMultiCaseAsset {
  return "cases" in asset && Array.isArray(asset.cases);
}

/**
 * Normalizes any single-case or multi-case YAML asset into flat executable `YamlTestCase[]`,
 * inheriting file-level `app`, `data`, and `tags` into each nested case.
 */
export function expandYamlAssetToTestCases(asset: YamlTestAsset): YamlTestCase[] {
  if (!isMultiCaseAsset(asset)) {
    return [asset];
  }
  return asset.cases.map((c) => ({
    name: `${asset.name} › ${c.name}`,
    app: c.app ?? asset.app,
    description: c.description ?? asset.description,
    data: c.data ?? asset.data,
    ...((c.skip ?? asset.skip) !== undefined ? { skip: c.skip ?? asset.skip } : {}),
    ...(c.forEach ? { forEach: c.forEach } : {}),
    tags: Array.from(new Set([...(asset.tags ?? []), ...(c.tags ?? [])])),
    beforeSteps: [...(asset.beforeSteps ?? []), ...(c.beforeSteps ?? [])],
    steps: c.steps,
    afterSteps: [...(c.afterSteps ?? []), ...(asset.afterSteps ?? [])],
  }));
}

export function exportYamlTestCaseJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(YamlTestAssetSchema) as Record<string, unknown>;
}

export function exportJsonSuiteJsonSchema(): Record<string, unknown> {
  return z.toJSONSchema(JsonTestSuiteSchema) as Record<string, unknown>;
}
