import fs from "node:fs/promises";
import path from "node:path";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import type { LoadedQakitRuntime } from "../config.js";
import type { SuiteRunResult } from "../runner/suite-runner.js";
import type { RunTestOptions, TestRunResult } from "../runner/test-runner.js";
import { runTestAssetFile } from "../runner/test-runner.js";
import { resolveSafePath } from "../security/path-guard.js";
import { loadJsonTestSuite, parseYamlTestAsset } from "../spec/parser.js";
import type { YamlStep, YamlTestAsset } from "../spec/schemas.js";

const IGNORED_DIRS = new Set(["node_modules", ".git", "dist", ".qakit"]);
const FORBIDDEN_TOP_SEGMENTS = new Set(["node_modules", ".git", ".qakit", "dist"]);
const PROTECTED_ROOT_FILE_RE =
  /^(qakit\.config\.[^/]+|package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|package-lock\.json|yarn\.lock|tsconfig(\.[^/]+)?\.json|biome\.json|\.env(\.[^/]+)?)$/i;

function pathsEqual(a: string, b: string): boolean {
  const na = path.resolve(a);
  const nb = path.resolve(b);
  return process.platform === "win32" ? na.toLowerCase() === nb.toLowerCase() : na === nb;
}

function resolveProtectedSafePath(
  workspaceRoot: string,
  rel: string,
): { absPath: string; normRel: string } {
  const absPath = resolveSafePath(workspaceRoot, rel);
  const normRel = toPosix(path.relative(workspaceRoot, absPath));
  if (!normRel || normRel === "." || normRel.startsWith("..")) {
    throw new Error("Path cannot be empty, workspace root, or outside workspace.");
  }
  const segments = normRel.split("/");
  if (segments.some((seg) => FORBIDDEN_TOP_SEGMENTS.has(seg))) {
    throw new Error(`Access to protected directory in "${normRel}" is not allowed.`);
  }
  if (segments.length === 1 && PROTECTED_ROOT_FILE_RE.test(normRel)) {
    throw new Error(`Protected project file "${normRel}" cannot be moved or deleted.`);
  }
  return { absPath, normRel };
}

export interface WorkspaceTreeNode {
  readonly name: string;
  readonly path: string;
  readonly kind: "folder" | "test" | "suite" | "data";
  readonly children?: WorkspaceTreeNode[];
}

export interface WorkspaceAssetsIndex {
  readonly tests: string[];
  readonly suites: string[];
  readonly dataFiles: string[];
  readonly folders: string[];
  readonly tree: {
    readonly tests: WorkspaceTreeNode[];
    readonly suites: WorkspaceTreeNode[];
    readonly dataFiles: WorkspaceTreeNode[];
  };
}

export interface MoveAssetResult {
  readonly from: string;
  readonly to: string;
  readonly isDirectory: boolean;
  readonly updatedSuites: string[];
  readonly updatedYamlFiles: string[];
}

function toPosix(rel: string): string {
  return rel.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "");
}

async function walkWorkspace(
  workspaceRoot: string,
  dir: string,
  acc: { tests: string[]; suites: string[]; dataFiles: string[]; folders: string[] },
): Promise<void> {
  let entries: import("node:fs").Dirent[];
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    const rel = toPosix(path.relative(workspaceRoot, full));
    if (entry.isDirectory()) {
      acc.folders.push(rel);
      await walkWorkspace(workspaceRoot, full, acc);
    } else if (/\.ya?ml$/i.test(entry.name)) {
      acc.tests.push(rel);
    } else if (/\.suite\.json$/i.test(entry.name)) {
      acc.suites.push(rel);
    } else if (/\.data\.(js|ts|mjs)$/i.test(entry.name)) {
      acc.dataFiles.push(rel);
    }
  }
}

function buildCategoryTree(
  files: readonly string[],
  folders: readonly string[],
  fileKind: "test" | "suite" | "data",
  rootPrefix: string,
): WorkspaceTreeNode[] {
  interface MutableNode {
    name: string;
    path: string;
    kind: "folder" | "test" | "suite" | "data";
    children?: Map<string, MutableNode>;
  }

  const root = new Map<string, MutableNode>();

  const ensureFolderPath = (folderPath: string) => {
    const parts = folderPath.split("/").filter(Boolean);
    let currentMap = root;
    let accum = "";
    for (const part of parts) {
      accum = accum ? `${accum}/${part}` : part;
      let existing = currentMap.get(part);
      if (!existing) {
        const children = new Map<string, MutableNode>();
        existing = { name: part, path: accum, kind: "folder", children };
        currentMap.set(part, existing);
        currentMap = children;
      } else {
        if (!existing.children) {
          existing.children = new Map();
        }
        currentMap = existing.children;
      }
    }
    return currentMap;
  };

  for (const folder of folders) {
    if (folder === rootPrefix || folder.startsWith(`${rootPrefix}/`)) {
      ensureFolderPath(folder);
    }
  }

  for (const file of files) {
    const parts = file.split("/").filter(Boolean);
    const fileName = parts.pop();
    if (!fileName) continue;
    const parentMap = parts.length > 0 ? ensureFolderPath(parts.join("/")) : root;
    parentMap.set(fileName, { name: fileName, path: file, kind: fileKind });
  }

  const freeze = (map: Map<string, MutableNode>): WorkspaceTreeNode[] => {
    const nodes = Array.from(map.values()).map((n): WorkspaceTreeNode => {
      if (n.kind === "folder") {
        return {
          name: n.name,
          path: n.path,
          kind: "folder",
          children: freeze(n.children ?? new Map()),
        };
      }
      return { name: n.name, path: n.path, kind: n.kind };
    });
    nodes.sort((a, b) => {
      if (a.kind === "folder" && b.kind !== "folder") return -1;
      if (a.kind !== "folder" && b.kind === "folder") return 1;
      return a.name.localeCompare(b.name);
    });
    return nodes;
  };

  return freeze(root);
}

/**
 * Indexes all YAML test assets, JSON suites, `$data` modules, and folders
 * in the workspace, returning both flat sorted lists and nested folder trees.
 */
export async function listWorkspaceAssets(workspaceRoot: string): Promise<WorkspaceAssetsIndex> {
  const acc = {
    tests: [] as string[],
    suites: [] as string[],
    dataFiles: [] as string[],
    folders: [] as string[],
  };
  await walkWorkspace(workspaceRoot, workspaceRoot, acc);
  acc.tests.sort();
  acc.suites.sort();
  acc.dataFiles.sort();
  acc.folders.sort();

  return {
    ...acc,
    tree: {
      tests: buildCategoryTree(acc.tests, acc.folders, "test", "tests"),
      suites: buildCategoryTree(acc.suites, acc.folders, "suite", "suites"),
      dataFiles: buildCategoryTree(acc.dataFiles, acc.folders, "data", "data"),
    },
  };
}

export async function createWorkspaceFolder(
  workspaceRoot: string,
  relativePath: string,
): Promise<{ path: string; created: true }> {
  const { absPath, normRel } = resolveProtectedSafePath(workspaceRoot, relativePath);
  await fs.mkdir(absPath, { recursive: true });
  return { path: normRel, created: true };
}

export function computeRelativeAssetPath(fromFileRel: string, toFileRel: string): string {
  const fromDir = path.posix.dirname(toPosix(fromFileRel));
  const rel = path.posix.relative(fromDir, toPosix(toFileRel));
  return rel.startsWith(".") ? rel : `./${rel}`;
}

function remapMovedAbsolutePath(
  absTarget: string,
  oldAbs: string,
  newAbs: string,
  isDirectory: boolean,
): string | undefined {
  const normTarget = path.resolve(absTarget);
  const normOld = path.resolve(oldAbs);
  if (!isDirectory) {
    return pathsEqual(normTarget, normOld) ? path.resolve(newAbs) : undefined;
  }
  const rel = path.relative(normOld, normTarget);
  if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) {
    return path.resolve(newAbs, rel);
  }
  return undefined;
}

/**
 * Safely renames or moves a workspace file or folder and automatically updates:
 * 1. All `.suite.json` references (`tests[]` and `setup`) pointing to moved YAML files (or inside moved suites).
 * 2. Relative `data:` paths inside moved YAML files (or pointing to moved data files).
 */
export async function moveOrRenameWorkspaceAsset(
  workspaceRoot: string,
  fromRel: string,
  toRel: string,
): Promise<MoveAssetResult> {
  const { absPath: oldAbs, normRel: fromNorm } = resolveProtectedSafePath(workspaceRoot, fromRel);
  const { absPath: newAbs, normRel: toNorm } = resolveProtectedSafePath(workspaceRoot, toRel);
  if (pathsEqual(oldAbs, newAbs)) {
    throw new Error("Source and destination paths are identical.");
  }

  const stat = await fs.stat(oldAbs);
  const isDirectory = stat.isDirectory();

  // Prevent moving a folder into itself
  if (isDirectory) {
    const relCheck = path.relative(oldAbs, newAbs);
    if (relCheck === "" || (!relCheck.startsWith("..") && !path.isAbsolute(relCheck))) {
      throw new Error("Cannot move a folder into itself.");
    }
  }

  const destExists = await fs
    .access(newAbs)
    .then(() => true)
    .catch(() => false);
  if (destExists) {
    throw new Error(`Destination already exists: "${toNorm}".`);
  }

  await fs.mkdir(path.dirname(newAbs), { recursive: true });
  await fs.rename(oldAbs, newAbs);

  const updatedSuites: string[] = [];
  const updatedYamlFiles: string[] = [];
  const index = await listWorkspaceAssets(workspaceRoot);

  // 1. Update relative `tests[]` and `setup` in all `.suite.json` files (including moved suites!)
  for (const suiteRel of index.suites) {
    const suiteAbs = resolveSafePath(workspaceRoot, suiteRel);
    const oldSuiteAbs = remapMovedAbsolutePath(suiteAbs, newAbs, oldAbs, isDirectory);
    const wasThisSuiteMoved = Boolean(oldSuiteAbs);
    const prevSuiteDir = path.dirname(oldSuiteAbs ?? suiteAbs);

    let rawSuite: Record<string, unknown>;
    try {
      rawSuite = JSON.parse(await fs.readFile(suiteAbs, "utf8")) as Record<string, unknown>;
    } catch {
      continue;
    }

    let changed = false;
    const rewriteSuiteRef = (entry: string): string => {
      const prevTargetAbs = path.resolve(prevSuiteDir, entry);
      const remappedTargetAbs = remapMovedAbsolutePath(prevTargetAbs, oldAbs, newAbs, isDirectory);
      if (!wasThisSuiteMoved && !remappedTargetAbs) return entry;
      const finalAbs = remappedTargetAbs ?? prevTargetAbs;
      const nextRel = computeRelativeAssetPath(suiteRel, path.relative(workspaceRoot, finalAbs));
      if (nextRel !== entry) changed = true;
      return nextRel;
    };

    if (Array.isArray(rawSuite.tests)) {
      rawSuite.tests = rawSuite.tests.map((entry) =>
        typeof entry === "string" ? rewriteSuiteRef(entry) : entry,
      );
    }
    if (typeof rawSuite.setup === "string") {
      rawSuite.setup = rewriteSuiteRef(rawSuite.setup);
    }
    if (typeof rawSuite.teardown === "string") {
      rawSuite.teardown = rewriteSuiteRef(rawSuite.teardown);
    }

    if (changed) {
      await fs.writeFile(suiteAbs, `${JSON.stringify(rawSuite, null, 2)}\n`, "utf8");
      updatedSuites.push(suiteRel);
    }
  }

  // 2. Update relative `data:` paths ONLY when this YAML or its `data:` target was moved
  for (const yamlRel of index.tests) {
    const yamlAbs = resolveSafePath(workspaceRoot, yamlRel);
    const oldYamlAbs = remapMovedAbsolutePath(yamlAbs, newAbs, oldAbs, isDirectory);
    const wasThisYamlMoved = Boolean(oldYamlAbs);
    const prevYamlDir = path.dirname(oldYamlAbs ?? yamlAbs);

    let parsed: unknown;
    try {
      parsed = parseYaml(await fs.readFile(yamlAbs, "utf8"));
    } catch {
      continue;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
    const obj = parsed as Record<string, unknown>;
    let changed = false;

    const rewriteDataField = (container: Record<string, unknown>) => {
      if (typeof container.data !== "string" || !container.data.trim()) return;
      const prevDataAbs = path.resolve(prevYamlDir, container.data);
      const remappedDataAbs = remapMovedAbsolutePath(prevDataAbs, oldAbs, newAbs, isDirectory);
      if (!wasThisYamlMoved && !remappedDataAbs) return;
      const finalDataAbs = remappedDataAbs ?? prevDataAbs;
      const nextRel = computeRelativeAssetPath(yamlRel, path.relative(workspaceRoot, finalDataAbs));
      if (nextRel !== container.data) {
        container.data = nextRel;
        changed = true;
      }
    };

    rewriteDataField(obj);
    if (Array.isArray(obj.cases)) {
      for (const c of obj.cases) {
        if (c && typeof c === "object" && !Array.isArray(c)) {
          rewriteDataField(c as Record<string, unknown>);
        }
      }
    }

    if (changed) {
      await fs.writeFile(yamlAbs, stringifyYaml(obj), "utf8");
      updatedYamlFiles.push(yamlRel);
    }
  }

  return {
    from: fromNorm,
    to: toNorm,
    isDirectory,
    updatedSuites,
    updatedYamlFiles,
  };
}

export async function deleteWorkspaceAsset(
  workspaceRoot: string,
  relativePath: string,
): Promise<{ deleted: string }> {
  const { absPath, normRel } = resolveProtectedSafePath(workspaceRoot, relativePath);
  await fs.rm(absPath, { recursive: true, force: true });
  return { deleted: normRel };
}

/**
 * Adds one or more workspace-relative YAML test paths to a `.suite.json` file
 * (creating the suite if it does not exist yet) without duplicate entries.
 */
export async function addTestsToSuiteFile(
  workspaceRoot: string,
  suiteRelPath: string,
  testRelPaths: readonly string[],
  options: { name?: string; description?: string; workers?: number } = {},
): Promise<{ suitePath: string; addedCount: number; totalTests: number }> {
  if (!/\.suite\.json$/i.test(suiteRelPath)) {
    throw new Error('Suite path must end with ".suite.json".');
  }
  const suiteAbs = resolveSafePath(workspaceRoot, suiteRelPath);
  const normSuiteRel = toPosix(path.relative(workspaceRoot, suiteAbs));

  let suiteObj: {
    name: string;
    description?: string;
    setup?: string;
    tests: string[];
    tags?: string[];
    workers: number;
    retries: number;
    stopOnFailure: boolean;
  };

  try {
    const loaded = await loadJsonTestSuite(workspaceRoot, suiteRelPath);
    suiteObj = { ...loaded.suite, tests: [...loaded.suite.tests] };
  } catch {
    suiteObj = {
      name: options.name ?? path.basename(suiteRelPath, ".suite.json").replace(/[-_]+/g, " "),
      ...(options.description ? { description: options.description } : {}),
      tests: [],
      tags: [],
      workers: options.workers ?? 2,
      retries: 0,
      stopOnFailure: false,
    };
  }

  const existingAbs = new Set(
    suiteObj.tests.map((t) => path.resolve(path.dirname(suiteAbs), t).toLowerCase()),
  );
  let addedCount = 0;
  for (const tRel of testRelPaths) {
    if (!/\.ya?ml$/i.test(tRel)) continue;
    const tAbs = resolveSafePath(workspaceRoot, tRel);
    if (existingAbs.has(tAbs.toLowerCase())) continue;
    existingAbs.add(tAbs.toLowerCase());
    suiteObj.tests.push(computeRelativeAssetPath(normSuiteRel, path.relative(workspaceRoot, tAbs)));
    addedCount++;
  }

  if (suiteObj.tests.length === 0) {
    throw new Error("At least one valid .yaml test path is required to save a suite.");
  }

  await fs.mkdir(path.dirname(suiteAbs), { recursive: true });
  await fs.writeFile(suiteAbs, `${JSON.stringify(suiteObj, null, 2)}\n`, "utf8");
  return {
    suitePath: normSuiteRel,
    addedCount,
    totalTests: suiteObj.tests.length,
  };
}

export async function saveYamlTestAssetFile(
  workspaceRoot: string,
  relativePath: string,
  options: {
    readonly mode?: "replace" | "append_case";
    readonly asset?: Record<string, unknown>;
    readonly rawYaml?: string;
    readonly caseToAppend?: {
      readonly name: string;
      readonly description?: string;
      readonly data?: string;
      readonly forEach?: string;
      readonly tags?: string[];
      readonly beforeSteps?: readonly YamlStep[];
      readonly steps: readonly YamlStep[];
      readonly afterSteps?: readonly YamlStep[];
    };
    readonly defaultApp?: string;
    readonly defaultAssetName?: string;
    readonly defaultDataPath?: string;
    readonly defaultTags?: string[];
    /** Optional pre-write validation hook (runs before any disk mutation). */
    readonly validateAsset?: (asset: YamlTestAsset) => void;
  },
): Promise<{ filePath: string; relativePath: string; yaml: string; asset: YamlTestAsset }> {
  if (!/\.ya?ml$/i.test(relativePath)) {
    throw new Error('YAML test path must end with ".yaml" or ".yml".');
  }
  const safePath = resolveSafePath(workspaceRoot, relativePath);
  const normRel = toPosix(path.relative(workspaceRoot, safePath));

  let yamlText: string;
  if (options.mode === "append_case") {
    if (!options.caseToAppend || options.caseToAppend.steps.length === 0) {
      throw new Error("append_case requires caseToAppend with at least one step.");
    }
    let existingRaw: Record<string, unknown> | undefined;
    let rawText: string | undefined;
    try {
      rawText = await fs.readFile(safePath, "utf8");
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code !== "ENOENT") {
        throw err;
      }
    }
    if (rawText !== undefined) {
      const parsed = parseYaml(rawText);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error(
          `Existing YAML file "${normRel}" does not contain a valid YAML object. Refusing to overwrite in append_case mode.`,
        );
      }
      existingRaw = parsed as Record<string, unknown>;
    }

    const newCaseObj: Record<string, unknown> = {
      name: options.caseToAppend.name,
      ...(options.caseToAppend.description
        ? { description: options.caseToAppend.description }
        : {}),
      ...(options.caseToAppend.data ? { data: options.caseToAppend.data } : {}),
      ...(options.caseToAppend.forEach ? { forEach: options.caseToAppend.forEach } : {}),
      ...(options.caseToAppend.tags?.length ? { tags: options.caseToAppend.tags } : {}),
      ...(options.caseToAppend.beforeSteps?.length
        ? { beforeSteps: options.caseToAppend.beforeSteps }
        : {}),
      steps: options.caseToAppend.steps,
      ...(options.caseToAppend.afterSteps?.length
        ? { afterSteps: options.caseToAppend.afterSteps }
        : {}),
    };

    if (!existingRaw) {
      if (!options.defaultApp) {
        throw new Error("defaultApp is required when creating a new multi-case YAML file.");
      }
      existingRaw = {
        name: options.defaultAssetName ?? options.caseToAppend.name,
        app: options.defaultApp,
        ...(options.defaultDataPath ? { data: options.defaultDataPath } : {}),
        ...(options.defaultTags?.length ? { tags: options.defaultTags } : {}),
        cases: [newCaseObj],
      };
    } else if (Array.isArray(existingRaw.cases)) {
      existingRaw.cases = [...existingRaw.cases, newCaseObj];
    } else {
      const firstCase: Record<string, unknown> = {
        name: typeof existingRaw.name === "string" ? existingRaw.name : "Case 1",
        ...(existingRaw.forEach ? { forEach: existingRaw.forEach } : {}),
        ...(Array.isArray(existingRaw.beforeSteps) && existingRaw.beforeSteps.length > 0
          ? { beforeSteps: existingRaw.beforeSteps }
          : {}),
        steps: Array.isArray(existingRaw.steps) ? existingRaw.steps : [],
        ...(Array.isArray(existingRaw.afterSteps) && existingRaw.afterSteps.length > 0
          ? { afterSteps: existingRaw.afterSteps }
          : {}),
      };
      delete existingRaw.forEach;
      delete existingRaw.beforeSteps;
      delete existingRaw.steps;
      delete existingRaw.afterSteps;
      existingRaw.cases = [firstCase, newCaseObj];
    }

    yamlText = stringifyYaml(existingRaw, { indent: 2 });
  } else if (options.rawYaml !== undefined) {
    yamlText = options.rawYaml;
  } else if (options.asset) {
    yamlText = stringifyYaml(options.asset, { indent: 2 });
  } else {
    throw new Error("Either asset, rawYaml, or mode='append_case' must be provided.");
  }

  const validated = parseYamlTestAsset(yamlText, safePath);
  options.validateAsset?.(validated);
  await fs.mkdir(path.dirname(safePath), { recursive: true });
  await fs.writeFile(safePath, yamlText, "utf8");
  return { filePath: safePath, relativePath: normRel, yaml: yamlText, asset: validated };
}

/**
 * Recursively discovers and executes all `.yaml` test assets inside a workspace folder,
 * returning an aggregated `SuiteRunResult`.
 */
export async function runTestFolder(
  runtime: LoadedQakitRuntime,
  folderRelPath: string,
  options: RunTestOptions = {},
): Promise<SuiteRunResult> {
  const startedAt = Date.now();
  const folderAbs = resolveSafePath(runtime.workspaceRoot, folderRelPath);
  const stat = await fs.stat(folderAbs);
  if (!stat.isDirectory()) {
    throw new Error(`"${folderRelPath}" is not a directory.`);
  }

  const acc = {
    tests: [] as string[],
    suites: [] as string[],
    dataFiles: [] as string[],
    folders: [] as string[],
  };
  await walkWorkspace(runtime.workspaceRoot, folderAbs, acc);
  acc.tests.sort();
  if (acc.tests.length === 0) {
    throw new Error(`No YAML test files found inside folder "${folderRelPath}".`);
  }

  const results: TestRunResult[] = [];
  for (const rel of acc.tests) {
    const abs = resolveSafePath(runtime.workspaceRoot, rel);
    const caseResults = await runTestAssetFile(runtime, abs, options);
    results.push(...caseResults);
  }

  const passedCount = results.filter((r) => r.status === "passed").length;
  const failedCount = results.filter((r) => r.status === "failed").length;
  const normFolder = toPosix(path.relative(runtime.workspaceRoot, folderAbs)) || ".";

  return {
    name: `Folder: ${normFolder}`,
    filePath: folderAbs,
    workers: 1,
    status: failedCount === 0 ? "passed" : "failed",
    durationMs: Date.now() - startedAt,
    passedCount,
    failedCount,
    results,
  };
}
