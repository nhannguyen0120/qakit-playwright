import fs from "node:fs/promises";
import { parse as parseYaml } from "yaml";
import type { z } from "zod";
import { resolveSafePath } from "../security/path-guard.js";
import {
  expandYamlAssetToTestCases,
  type JsonTestSuite,
  JsonTestSuiteSchema,
  type YamlTestAsset,
  YamlTestAssetSchema,
  type YamlTestCase,
  YamlTestCaseSchema,
} from "./schemas.js";

function formatZodIssues(error: z.ZodError, filePath: string, kind: string): Error {
  const details = error.issues
    .map((issue) => {
      const pathStr = issue.path.length > 0 ? issue.path.join(".") : "(root)";
      return `  - ${pathStr}: ${issue.message}`;
    })
    .join("\n");

  return new Error(
    `Invalid ${kind} in "${filePath}":\n${details}\nHint: check required fields and action IDs against the qakit schema.`,
  );
}

export function parseYamlTestAsset(content: string, filePath: string): YamlTestAsset {
  let raw: unknown;
  try {
    raw = parseYaml(content);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `YAML syntax error in "${filePath}": ${msg}\nHint: check indentation and quotes in your YAML test file.`,
    );
  }

  const parsed = YamlTestAssetSchema.safeParse(raw);
  if (!parsed.success) {
    throw formatZodIssues(parsed.error, filePath, "YAML test asset");
  }
  return parsed.data;
}

export function parseYamlTestCase(content: string, filePath: string): YamlTestCase {
  let raw: unknown;
  try {
    raw = parseYaml(content);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `YAML syntax error in "${filePath}": ${msg}\nHint: check indentation and quotes in your YAML test case.`,
    );
  }

  const parsed = YamlTestCaseSchema.safeParse(raw);
  if (!parsed.success) {
    throw formatZodIssues(parsed.error, filePath, "YAML test case");
  }
  return parsed.data;
}

export async function loadYamlTestAsset(
  workspaceRoot: string,
  targetPath: string,
): Promise<{ filePath: string; asset: YamlTestAsset; testCases: YamlTestCase[] }> {
  const filePath = resolveSafePath(workspaceRoot, targetPath);
  const content = await fs.readFile(filePath, "utf8");
  const asset = parseYamlTestAsset(content, filePath);
  return { filePath, asset, testCases: expandYamlAssetToTestCases(asset) };
}

export async function loadYamlTestCase(
  workspaceRoot: string,
  targetPath: string,
): Promise<{ filePath: string; testCase: YamlTestCase }> {
  const { filePath, testCases } = await loadYamlTestAsset(workspaceRoot, targetPath);
  return { filePath, testCase: testCases[0]! };
}

export function parseJsonTestSuite(content: string, filePath: string): JsonTestSuite {
  let raw: unknown;
  try {
    raw = JSON.parse(content);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `JSON syntax error in "${filePath}": ${msg}\nHint: verify valid JSON syntax in your test suite file.`,
    );
  }

  const parsed = JsonTestSuiteSchema.safeParse(raw);
  if (!parsed.success) {
    throw formatZodIssues(parsed.error, filePath, "JSON test suite");
  }
  return parsed.data;
}

export async function loadJsonTestSuite(
  workspaceRoot: string,
  targetPath: string,
): Promise<{ filePath: string; suite: JsonTestSuite }> {
  const filePath = resolveSafePath(workspaceRoot, targetPath);
  const content = await fs.readFile(filePath, "utf8");
  return { filePath, suite: parseJsonTestSuite(content, filePath) };
}
