import fs from "node:fs/promises";
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  addTestsToSuiteFile,
  assertReadOnlySql,
  createWorkspaceFolder,
  deleteWorkspaceAsset,
  expandYamlAssetToTestCases,
  exportJsonSuiteJsonSchema,
  exportYamlTestCaseJsonSchema,
  type LoadedQakitRuntime,
  listWorkspaceAssets,
  loadDataModule,
  loadJsonTestSuite,
  loadYamlTestAsset,
  moveOrRenameWorkspaceAsset,
  parseJsonTestSuite,
  QakitLogger,
  redactSecrets,
  resolveSafePath,
  runTestAssetFile,
  runTestFolder,
  runTestSuiteFile,
  type SuiteRunResult,
  saveYamlTestAssetFile,
  writeAllureResults,
} from "@qakit-pw/core";
import { z } from "zod";
import { McpSessionStore } from "./session-store.js";

function jsonResult(payload: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(redactSecrets(payload), null, 2),
      },
    ],
  };
}

const QAKIT_AGENT_GUIDE = `# qakit Framework — External AI Agent Guide (Offline & Live MCP)

## Architecture
- **Declarative YAML Test Assets** (\`tests/<domain>/<feature>.yaml\`):
  - Single-case (\`steps: [...]\`) or Multi-case (\`cases: [...]\`).
  - Supports \`beforeSteps\`, \`steps\`, \`afterSteps\`, \`forEach: "$data.<array>"\` (\`$row.*\`, \`$rowIndex\`), \`$data.*\`, \`$vars.*\`, \`$env.*\`.
- **Test Data Modules** (\`data/<domain>/<name>.data.ts\`): exports static or dynamic test data bound to \`$data.*\`.
- **Regression Suites** (\`suites/<group>/<name>.suite.json\`): groups YAML test paths with \`setup\`, \`workers\`, \`retries\`, \`tags\`.

## End-to-End Agent Workflow (Requirement -> Regression Suite)
1. **Discover Workspace**: Call \`list_apps\`, \`list_actions(appId)\`, and \`list_assets\`.
2. **Option A — Live Exploration & Recording**:
   - Call \`session_start(appId, launchBrowser: true)\`.
   - Call \`session_exec(sessionId, "ui.goto", { url: "..." })\`.
   - Call \`session_snapshot(sessionId)\` to see interactive elements & Playwright-native recommended locators (\`testId\` > \`role+name\` > \`label\` > \`placeholder\` > \`text\`).
   - Drive the flow via \`session_exec\` (use \`session_undo\` / \`session_reset\` if a step is wrong).
   - Call \`session_save_yaml\` (with \`mode: "replace"\` or \`"append_case"\`, optional \`extractDataFile\`, optional \`addToSuite\`).
3. **Option B — Offline Authoring (No Browser Needed)**:
   - Organize folders with \`create_folder\`.
   - Write test data with \`save_data_file\`.
   - Write single/multi-case YAML with \`save_test_asset\` (validated automatically against registered actions).
   - Register tests into a regression suite with \`add_tests_to_suite\` or \`save_suite\`.
   - Verify syntax & references offline with \`validate_asset\`.
4. **Verify & Report**:
   - Run via \`run_test\`, \`run_folder\`, or \`run_suite\` (optionally passing \`allureResultsDir\` to emit official Allure 3 results).
   - Inspect read-only DB state anytime with \`db_list_tables\` and \`db_query\`.
`;

export function createQakitMcpServer(
  runtime: LoadedQakitRuntime,
  sharedSessions?: McpSessionStore,
): {
  server: McpServer;
  sessions: McpSessionStore;
} {
  const server = new McpServer({
    name: "qakit-mcp",
    version: "0.2.0",
  });
  const mcpLogger = new QakitLogger("info", { layer: "mcp" });
  const sessions = sharedSessions ?? new McpSessionStore(runtime);

  // =========================================================================
  // 1. DISCOVERY & WORKSPACE ASSETS
  // =========================================================================

  server.registerTool(
    "list_apps",
    {
      description: "List all configured target apps and environments in this qakit workspace.",
      inputSchema: {},
    },
    async () => {
      const apps = Object.entries(runtime.config.apps).map(([appId, cfg]) => ({
        appId,
        baseUrl: cfg.baseUrl,
        description: cfg.description ?? "",
        hasReadOnlyDb: Boolean(cfg.db || cfg.createDbAdapter),
        capabilities: cfg.capabilities ?? null,
        domainPacks: runtime.registry.getDomainPacksForApp(appId).map((p) => ({
          domain: p.domain,
          description: p.description ?? "",
        })),
      }));
      return jsonResult({
        workspaceRoot: runtime.workspaceRoot,
        environments: Object.keys(runtime.config.environments ?? {}),
        apps,
      });
    },
  );

  server.registerTool(
    "list_actions",
    {
      description:
        "List all registered actions available for a target app (Global actions + App-scoped actions) with their input JSON Schemas.",
      inputSchema: {
        appId: z.string().min(1).describe("Target app ID from list_apps"),
      },
    },
    async ({ appId }) => {
      if (!runtime.config.apps[appId]) {
        throw new Error(`Unknown app "${appId}". Call list_apps to see valid app IDs.`);
      }
      const actions = runtime.registry.listSchemasForApp(appId);
      return jsonResult({ appId, count: actions.length, actions });
    },
  );

  server.registerTool(
    "list_assets",
    {
      description:
        "List all folders, YAML test assets, JSON regression suites, and $data files in the workspace (both flat lists and nested folder tree).",
      inputSchema: {
        folder: z
          .string()
          .optional()
          .describe('Optional folder prefix filter (e.g. "tests/auth" or "suites")'),
      },
    },
    async ({ folder }) => {
      const index = await listWorkspaceAssets(runtime.workspaceRoot);
      if (!folder) return jsonResult(index);
      const prefix = folder.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "");
      const matches = (p: string) => p === prefix || p.startsWith(`${prefix}/`);
      return jsonResult({
        folder: prefix,
        tests: index.tests.filter(matches),
        suites: index.suites.filter(matches),
        dataFiles: index.dataFiles.filter(matches),
        folders: index.folders.filter(matches),
      });
    },
  );

  // =========================================================================
  // 2. LIVE BROWSER EXPLORATION, SNAPSHOT & RECORDING
  // =========================================================================

  server.registerTool(
    "session_start",
    {
      description:
        "Start a live, app-scoped test execution and recording session (with optional env & $data module).",
      inputSchema: {
        appId: z.string().min(1).describe("Target app ID"),
        env: z.string().optional().describe("Optional environment name from qakit.config.ts"),
        dataFile: z.string().optional().describe("Optional relative path to .js/.ts $data module"),
        launchBrowser: z
          .boolean()
          .optional()
          .describe("Set true to pre-launch Playwright browser immediately"),
      },
    },
    async ({ appId, env, dataFile, launchBrowser }) => {
      const info = await sessions.start({ appId, env, dataFile, launchBrowser });
      return jsonResult(info);
    },
  );

  server.registerTool(
    "session_snapshot",
    {
      description:
        "Inspect the live browser page in an active session: returns URL, title, visible interactive elements with recommended Playwright-native locators (testId > role+name > label > placeholder > text), plus optional ARIA tree or screenshot.",
      inputSchema: {
        sessionId: z.string().min(1).describe("Session ID from session_start"),
        includeAriaSnapshot: z
          .boolean()
          .optional()
          .describe("Include full Playwright ARIA snapshot YAML tree"),
        includeScreenshot: z
          .boolean()
          .optional()
          .describe("Include base64 PNG screenshot of current page"),
        maxElements: z
          .number()
          .int()
          .min(1)
          .max(200)
          .optional()
          .describe("Maximum interactive elements to return (default 80)"),
      },
    },
    async ({ sessionId, includeAriaSnapshot, includeScreenshot, maxElements }) => {
      const snap = await sessions.snapshot({
        sessionId,
        includeAriaSnapshot,
        includeScreenshot,
        maxElements,
      });
      return jsonResult(snap);
    },
  );

  server.registerTool(
    "session_exec",
    {
      description:
        "Execute a registered Global or App-scoped action in an active session and record it on success.",
      inputSchema: {
        sessionId: z.string().min(1).describe("Session ID from session_start"),
        actionId: z.string().min(1).describe("Registered action ID from list_actions"),
        params: z
          .record(z.string(), z.unknown())
          .optional()
          .describe("Action input parameters (supports $data.*, $vars.*, $env.* references)"),
        saveAs: z.string().optional().describe("Optional variable name to store action output"),
        stepName: z.string().optional().describe("Optional human-readable step label"),
      },
    },
    async ({ sessionId, actionId, params, saveAs, stepName }) => {
      const result = await sessions.exec({ sessionId, actionId, params, saveAs, stepName });
      return jsonResult(result);
    },
  );

  server.registerTool(
    "session_undo",
    {
      description: "Remove the last recorded step from an active recording session.",
      inputSchema: {
        sessionId: z.string().min(1).describe("Session ID"),
      },
    },
    async ({ sessionId }) => jsonResult(sessions.undo(sessionId)),
  );

  server.registerTool(
    "session_reset",
    {
      description: "Clear all recorded steps in an active session without closing the browser.",
      inputSchema: {
        sessionId: z.string().min(1).describe("Session ID"),
      },
    },
    async ({ sessionId }) => jsonResult(sessions.reset(sessionId)),
  );

  server.registerTool(
    "session_save_yaml",
    {
      description:
        "Save verified steps recorded in a session into a YAML test asset (supports creating a new file or appending as a new case into an existing Multi-Case YAML, auto-extracting $data, and adding to a regression suite).",
      inputSchema: {
        sessionId: z.string().min(1).describe("Session ID from session_start"),
        relativePath: z
          .string()
          .regex(/\.ya?ml$/i, "Path must end with .yaml or .yml")
          .describe('Workspace-relative YAML path (e.g. "tests/checkout/payment.yaml")'),
        name: z.string().min(1).describe("Test asset display name"),
        caseName: z
          .string()
          .optional()
          .describe('Case name when mode="append_case" (defaults to name)'),
        mode: z
          .enum(["replace", "append_case"])
          .optional()
          .describe(
            '"replace" overwrites/creates file (default); "append_case" appends to cases[]',
          ),
        description: z.string().optional().describe("Optional test case description"),
        tags: z.array(z.string()).optional().describe("Optional tags"),
        extractDataFile: z
          .string()
          .optional()
          .describe(
            'Optional ".data.ts" path to auto-extract hardcoded ui.fill values into $data.*',
          ),
        addToSuite: z
          .string()
          .optional()
          .describe('Optional ".suite.json" path to automatically register this test in'),
        closeSession: z
          .boolean()
          .optional()
          .describe("Close the session after saving (default: true)"),
      },
    },
    async (args) => {
      const saved = await sessions.saveYaml(args);
      return jsonResult(saved);
    },
  );

  server.registerTool(
    "list_sessions",
    {
      description: "List all active live MCP sessions.",
      inputSchema: {},
    },
    async () => jsonResult({ sessions: sessions.listSessions() }),
  );

  server.registerTool(
    "session_close",
    {
      description: "Close an active session and dispose its Playwright browser/API/DB handles.",
      inputSchema: {
        sessionId: z.string().min(1).describe("Session ID to close"),
      },
    },
    async ({ sessionId }) => {
      await sessions.close(sessionId);
      return jsonResult({ closed: true, sessionId });
    },
  );

  // =========================================================================
  // 3. OFFLINE & WORKSPACE CRUD (FOLDERS, YAML ASSETS, $DATA, SUITES)
  // =========================================================================

  server.registerTool(
    "create_folder",
    {
      description:
        'Create a folder inside the workspace (e.g. "tests/auth", "suites/regression", "data/auth").',
      inputSchema: {
        relativePath: z.string().min(1).describe("Workspace-relative folder path"),
      },
    },
    async ({ relativePath }) =>
      jsonResult(await createWorkspaceFolder(runtime.workspaceRoot, relativePath)),
  );

  server.registerTool(
    "move_or_rename_asset",
    {
      description:
        "Move or rename a file or folder and automatically refactor relative paths in all referencing .suite.json files and YAML data: links.",
      inputSchema: {
        fromPath: z.string().min(1).describe("Current workspace-relative file or folder path"),
        toPath: z.string().min(1).describe("New workspace-relative file or folder path"),
      },
    },
    async ({ fromPath, toPath }) =>
      jsonResult(await moveOrRenameWorkspaceAsset(runtime.workspaceRoot, fromPath, toPath)),
  );

  server.registerTool(
    "delete_asset",
    {
      description: "Delete a workspace file or folder (tests, suites, data, or custom subfolder).",
      inputSchema: {
        relativePath: z.string().min(1).describe("Workspace-relative path to delete"),
      },
    },
    async ({ relativePath }) =>
      jsonResult(await deleteWorkspaceAsset(runtime.workspaceRoot, relativePath)),
  );

  server.registerTool(
    "get_test_asset",
    {
      description: "Read and parse a single-case or multi-case YAML test asset from the workspace.",
      inputSchema: {
        relativePath: z.string().min(1).describe("Workspace-relative .yaml/.yml path"),
      },
    },
    async ({ relativePath }) => {
      const loaded = await loadYamlTestAsset(runtime.workspaceRoot, relativePath);
      const rawYaml = await fs.readFile(loaded.filePath, "utf8");
      return jsonResult({
        path: relativePath,
        asset: loaded.asset,
        caseCount: loaded.testCases.length,
        rawYaml,
      });
    },
  );

  server.registerTool(
    "save_test_asset",
    {
      description:
        "Create, update, or append a case to a YAML test asset (works 100% offline). Validates schema & registered actions before writing.",
      inputSchema: {
        relativePath: z
          .string()
          .regex(/\.ya?ml$/i, "Path must end with .yaml or .yml")
          .describe('Workspace-relative path (e.g. "tests/auth/login.yaml")'),
        mode: z
          .enum(["replace", "append_case"])
          .optional()
          .describe('"replace" (default) or "append_case" to add a case into a multi-case YAML'),
        asset: z
          .record(z.string(), z.unknown())
          .optional()
          .describe("Structured YAML asset object (when mode='replace')"),
        rawYaml: z.string().optional().describe("Raw YAML text (alternative to asset)"),
        caseToAppend: z
          .object({
            name: z.string().min(1),
            description: z.string().optional(),
            data: z.string().optional(),
            forEach: z.string().optional(),
            tags: z.array(z.string()).optional(),
            beforeSteps: z.array(z.any()).optional(),
            steps: z.array(z.any()).min(1),
            afterSteps: z.array(z.any()).optional(),
          })
          .optional()
          .describe("Case object to append when mode='append_case'"),
        defaultApp: z
          .string()
          .optional()
          .describe("Target app ID when creating a brand-new file with mode='append_case'"),
        defaultAssetName: z.string().optional(),
        defaultDataPath: z.string().optional(),
        addToSuite: z
          .string()
          .optional()
          .describe('Optional ".suite.json" path to automatically register this test in'),
      },
    },
    async (args) => {
      const saved = await saveYamlTestAssetFile(runtime.workspaceRoot, args.relativePath, {
        mode: args.mode,
        asset: args.asset,
        rawYaml: args.rawYaml,
        caseToAppend: args.caseToAppend as never,
        defaultApp: args.defaultApp,
        defaultAssetName: args.defaultAssetName,
        defaultDataPath: args.defaultDataPath,
        validateAsset(validatedAsset) {
          const testCases = expandYamlAssetToTestCases(validatedAsset);
          for (const tc of testCases) {
            if (!runtime.config.apps[tc.app]) {
              throw new Error(`Unknown app "${tc.app}" in "${args.relativePath}".`);
            }
            const allSteps = [...(tc.beforeSteps ?? []), ...tc.steps, ...(tc.afterSteps ?? [])];
            for (const step of allSteps) {
              runtime.registry.resolve(tc.app, step.action);
            }
          }
        },
      });

      const caseCount = expandYamlAssetToTestCases(saved.asset).length;
      let suiteUpdate: { suitePath: string; addedCount: number; totalTests: number } | undefined;
      if (args.addToSuite) {
        suiteUpdate = await addTestsToSuiteFile(runtime.workspaceRoot, args.addToSuite, [
          saved.relativePath,
        ]);
      }

      return jsonResult({
        saved: true,
        relativePath: saved.relativePath,
        caseCount,
        ...(suiteUpdate ? { suiteUpdate } : {}),
      });
    },
  );

  server.registerTool(
    "get_data_file",
    {
      description: "Read a .data.ts / .data.js module and return its raw code and resolved keys.",
      inputSchema: {
        relativePath: z
          .string()
          .regex(/\.data\.(js|ts|mjs)$/i, "Must end with .data.ts, .data.js, or .data.mjs"),
      },
    },
    async ({ relativePath }) => {
      const safePath = resolveSafePath(runtime.workspaceRoot, relativePath);
      const content = await fs.readFile(safePath, "utf8");
      let preview: unknown = null;
      try {
        preview = redactSecrets(await loadDataModule(runtime.workspaceRoot, relativePath));
      } catch (err) {
        preview = { error: err instanceof Error ? err.message : String(err) };
      }
      return jsonResult({ path: relativePath, content, preview });
    },
  );

  server.registerTool(
    "save_data_file",
    {
      description:
        "Create or update a .data.ts / .data.js test data module (accepts a plain dataObject or raw TS/JS content).",
      inputSchema: {
        relativePath: z
          .string()
          .regex(/\.data\.(js|ts|mjs)$/i, "Must end with .data.ts, .data.js, or .data.mjs"),
        dataObject: z
          .record(z.string(), z.unknown())
          .optional()
          .describe("Plain JSON object to serialize as `export default () => (...)`"),
        content: z.string().optional().describe("Raw TS/JS source (alternative to dataObject)"),
      },
    },
    async ({ relativePath, dataObject, content }) => {
      if (content === undefined && !dataObject) {
        throw new Error('Provide either "dataObject" or "content".');
      }
      const safePath = resolveSafePath(runtime.workspaceRoot, relativePath);
      const fileContent =
        content !== undefined
          ? content
          : `export default () => (${JSON.stringify(dataObject, null, 2)});\n`;
      await fs.mkdir(path.dirname(safePath), { recursive: true });
      await fs.writeFile(safePath, fileContent, "utf8");
      return jsonResult({ saved: true, path: relativePath });
    },
  );

  server.registerTool(
    "get_suite",
    {
      description: "Read and parse a .suite.json regression test suite.",
      inputSchema: {
        relativePath: z.string().regex(/\.suite\.json$/i, "Must end with .suite.json"),
      },
    },
    async ({ relativePath }) => {
      const loaded = await loadJsonTestSuite(runtime.workspaceRoot, relativePath);
      return jsonResult({ path: relativePath, suite: loaded.suite });
    },
  );

  server.registerTool(
    "save_suite",
    {
      description: "Create or overwrite a .suite.json regression test suite.",
      inputSchema: {
        relativePath: z.string().regex(/\.suite\.json$/i, "Must end with .suite.json"),
        suite: z
          .record(z.string(), z.unknown())
          .describe("Suite JSON object matching JsonTestSuiteSchema"),
      },
    },
    async ({ relativePath, suite }) => {
      const safePath = resolveSafePath(runtime.workspaceRoot, relativePath);
      const rawJson = `${JSON.stringify(suite, null, 2)}\n`;
      const parsed = parseJsonTestSuite(rawJson, safePath);
      await fs.mkdir(path.dirname(safePath), { recursive: true });
      await fs.writeFile(safePath, rawJson, "utf8");
      return jsonResult({ saved: true, path: relativePath, suite: parsed });
    },
  );

  server.registerTool(
    "add_tests_to_suite",
    {
      description:
        "Add one or more YAML test paths (or all tests in a folder) to a .suite.json regression suite without duplicates (creates the suite if it doesn't exist).",
      inputSchema: {
        suitePath: z.string().regex(/\.suite\.json$/i, "Must end with .suite.json"),
        testPaths: z
          .array(z.string())
          .optional()
          .describe("Workspace-relative YAML test paths to add"),
        folder: z
          .string()
          .optional()
          .describe("Optional folder path to add all YAML tests inside it"),
        suiteName: z.string().optional().describe("Display name if creating a new suite"),
        workers: z.number().int().min(1).max(32).optional(),
      },
    },
    async ({ suitePath, testPaths, folder, suiteName, workers }) => {
      const pathsToAdd = [...(testPaths ?? [])];
      if (folder) {
        const index = await listWorkspaceAssets(runtime.workspaceRoot);
        const prefix = folder.replaceAll("\\", "/").replace(/^\/+|\/+$/g, "");
        for (const t of index.tests) {
          if (t === prefix || t.startsWith(`${prefix}/`)) pathsToAdd.push(t);
        }
      }
      const res = await addTestsToSuiteFile(runtime.workspaceRoot, suitePath, pathsToAdd, {
        name: suiteName,
        workers,
      });
      return jsonResult(res);
    },
  );

  server.registerTool(
    "validate_asset",
    {
      description:
        "Validate a YAML test asset or JSON suite offline against schema, registered actions, $data files, and setup references.",
      inputSchema: {
        targetPath: z.string().min(1).describe("Workspace-relative .yaml or .suite.json path"),
      },
    },
    async ({ targetPath }) => {
      const validateYaml = async (yamlRel: string) => {
        const { filePath, testCases } = await loadYamlTestAsset(runtime.workspaceRoot, yamlRel);
        for (const tc of testCases) {
          if (!runtime.config.apps[tc.app]) {
            throw new Error(`Unknown app "${tc.app}" in "${filePath}".`);
          }
          if (tc.data) {
            await loadDataModule(runtime.workspaceRoot, tc.data, filePath);
          }
          const allSteps = [...(tc.beforeSteps ?? []), ...tc.steps, ...(tc.afterSteps ?? [])];
          for (const s of allSteps) {
            runtime.registry.resolve(tc.app, s.action);
          }
        }
        return { filePath, caseCount: testCases.length };
      };

      if (targetPath.endsWith(".json")) {
        const { filePath, suite } = await loadJsonTestSuite(runtime.workspaceRoot, targetPath);
        if (suite.setup) {
          await validateYaml(path.resolve(path.dirname(filePath), suite.setup));
        }
        for (const rel of suite.tests) {
          await validateYaml(path.resolve(path.dirname(filePath), rel));
        }
        return jsonResult({
          valid: true,
          kind: "suite",
          name: suite.name,
          testFiles: suite.tests.length,
        });
      }
      const info = await validateYaml(targetPath);
      return jsonResult({ valid: true, kind: "test", ...info });
    },
  );

  // =========================================================================
  // 4. READ-ONLY DATABASE INSPECTION
  // =========================================================================

  server.registerTool(
    "db_list_tables",
    {
      description: "List tables in an app's configured read-only database.",
      inputSchema: {
        appId: z.string().min(1).describe("Target app ID"),
        env: z.string().optional(),
      },
    },
    async ({ appId, env }) => {
      const db = runtime.createDbAdapterForApp(appId, env);
      if (!db) {
        return jsonResult({ appId, tables: [], note: "No DB configured for this app." });
      }
      try {
        try {
          const rows = await db.queryAll(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
          );
          return jsonResult({ appId, tables: rows.map((r) => String(r.name ?? "")) });
        } catch {
          const rows = await db.queryAll(
            "SELECT table_name AS name FROM information_schema.tables WHERE table_schema NOT IN ('information_schema', 'pg_catalog', 'mysql', 'performance_schema', 'sys') ORDER BY table_name",
          );
          return jsonResult({ appId, tables: rows.map((r) => String(r.name ?? "")) });
        }
      } finally {
        await db.close();
      }
    },
  );

  server.registerTool(
    "db_query",
    {
      description:
        "Execute a strictly READ-ONLY SQL query (SELECT / WITH / EXPLAIN) against an app's configured database.",
      inputSchema: {
        appId: z.string().min(1).describe("Target app ID"),
        sql: z.string().min(1).describe("Read-only SQL query"),
        params: z.array(z.unknown()).optional().describe("Optional positional SQL parameters"),
        env: z.string().optional(),
      },
    },
    async ({ appId, sql, params, env }) => {
      assertReadOnlySql(sql);
      const db = runtime.createDbAdapterForApp(appId, env);
      if (!db) {
        throw new Error(`No database configured for app "${appId}".`);
      }
      try {
        const rows = await db.queryAll(sql, params ?? []);
        return jsonResult({ appId, rowCount: rows.length, rows: rows.slice(0, 100) });
      } finally {
        await db.close();
      }
    },
  );

  // =========================================================================
  // 5. EXECUTION & REPORTING (TEST, FOLDER, SUITE, ALLURE)
  // =========================================================================

  server.registerTool(
    "run_test",
    {
      description:
        "Deterministically execute a YAML test asset (all cases & forEach rows, or a single caseIndex) or JSON suite and return structured results.",
      inputSchema: {
        targetPath: z
          .string()
          .min(1)
          .optional()
          .describe("Workspace-relative path to .yaml or .suite.json"),
        relativePath: z
          .string()
          .min(1)
          .optional()
          .describe("Alias for targetPath (backward-compatible)"),
        caseIndex: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe("Optional 0-based case index for YAML"),
        env: z.string().optional().describe("Optional environment name"),
        workers: z
          .number()
          .int()
          .min(1)
          .max(32)
          .optional()
          .describe("Parallel workers for JSON suites"),
        tags: z.array(z.string()).optional().describe("Include tags (for suites)"),
        excludeTags: z.array(z.string()).optional().describe("Exclude tags (for suites)"),
        trace: z.enum(["off", "on", "retain-on-failure"]).optional(),
        screenshotEveryStep: z.boolean().optional(),
        allureResultsDir: z
          .string()
          .optional()
          .describe("Optional workspace-relative dir to write official Allure results"),
      },
    },
    async ({
      targetPath,
      relativePath,
      caseIndex,
      env,
      workers,
      tags,
      excludeTags,
      trace,
      screenshotEveryStep,
      allureResultsDir,
    }) => {
      const resolvedTarget = targetPath ?? relativePath;
      if (!resolvedTarget) {
        throw new Error('Provide "targetPath" (or "relativePath") to run_test.');
      }
      const safeTarget = resolveSafePath(runtime.workspaceRoot, resolvedTarget);
      mcpLogger.info("Executing run_test via MCP", { targetPath: resolvedTarget });
      const commonOpts = {
        env,
        origin: "mcp" as const,
        trace: trace ?? "retain-on-failure",
        screenshotOnFailure: true,
        screenshotEveryStep,
      };
      let result: SuiteRunResult | Awaited<ReturnType<typeof runTestAssetFile>>[number];
      if (safeTarget.endsWith(".json")) {
        result = await runTestSuiteFile(runtime, safeTarget, {
          ...commonOpts,
          workers,
          tags,
          excludeTags,
        });
      } else {
        const results = await runTestAssetFile(runtime, safeTarget, {
          ...commonOpts,
          ...(caseIndex !== undefined ? { caseIndex } : {}),
        });
        if (results.length === 1 && results[0]) {
          result = results[0];
        } else {
          const passedCount = results.filter((r) => r.status === "passed").length;
          const failedCount = results.filter((r) => r.status === "failed").length;
          result = {
            name: path.basename(safeTarget),
            filePath: safeTarget,
            workers: 1,
            status: failedCount === 0 ? "passed" : "failed",
            durationMs: results.reduce((sum, r) => sum + r.durationMs, 0),
            passedCount,
            failedCount,
            results,
          };
        }
      }

      if (allureResultsDir) {
        const safeAllure = resolveSafePath(runtime.workspaceRoot, allureResultsDir);
        await writeAllureResults(result, safeAllure, { envName: env });
      }
      return jsonResult(result);
    },
  );

  server.registerTool(
    "run_folder",
    {
      description: "Execute all YAML test assets recursively inside a workspace folder.",
      inputSchema: {
        folderPath: z.string().min(1).describe('Workspace-relative folder (e.g. "tests/auth")'),
        env: z.string().optional(),
        trace: z.enum(["off", "on", "retain-on-failure"]).optional(),
        screenshotEveryStep: z.boolean().optional(),
        allureResultsDir: z.string().optional(),
      },
    },
    async ({ folderPath, env, trace, screenshotEveryStep, allureResultsDir }) => {
      const result = await runTestFolder(runtime, folderPath, {
        env,
        origin: "mcp",
        trace: trace ?? "retain-on-failure",
        screenshotOnFailure: true,
        screenshotEveryStep,
      });
      if (allureResultsDir) {
        const safeAllure = resolveSafePath(runtime.workspaceRoot, allureResultsDir);
        await writeAllureResults(result, safeAllure, { envName: env });
      }
      return jsonResult(result);
    },
  );

  // =========================================================================
  // 6. MCP RESOURCES & WORKFLOW PROMPTS (FOR EXTERNAL PROJECT AGENTS)
  // =========================================================================

  server.registerResource(
    "qakit-guide",
    "qakit://guide",
    {
      title: "qakit Framework Agent Guide",
      description: "Complete offline & live workflow guide for external AI agents using qakit MCP.",
      mimeType: "text/markdown",
    },
    async () => ({
      contents: [{ uri: "qakit://guide", mimeType: "text/markdown", text: QAKIT_AGENT_GUIDE }],
    }),
  );

  server.registerResource(
    "qakit-test-asset-schema",
    "qakit://schemas/test-asset",
    {
      title: "YAML Test Asset JSON Schema",
      description: "Live JSON Schema for single-case and multi-case qakit YAML test assets.",
      mimeType: "application/json",
    },
    async () => ({
      contents: [
        {
          uri: "qakit://schemas/test-asset",
          mimeType: "application/json",
          text: JSON.stringify(exportYamlTestCaseJsonSchema(), null, 2),
        },
      ],
    }),
  );

  server.registerResource(
    "qakit-suite-schema",
    "qakit://schemas/suite",
    {
      title: "JSON Test Suite Schema",
      description: "Live JSON Schema for qakit .suite.json regression suites.",
      mimeType: "application/json",
    },
    async () => ({
      contents: [
        {
          uri: "qakit://schemas/suite",
          mimeType: "application/json",
          text: JSON.stringify(exportJsonSuiteJsonSchema(), null, 2),
        },
      ],
    }),
  );

  server.registerPrompt(
    "requirement_to_regression",
    {
      title: "Requirement to Regression Suite Workflow",
      description:
        "Guides an external AI agent from analyzing a feature requirement to recording/generating verified YAML tests, $data modules, and a regression suite.",
      argsSchema: {
        requirement: z.string().min(1).describe("Feature requirement or user story to cover"),
        appId: z.string().min(1).describe("Target app ID in qakit"),
        domainFolder: z
          .string()
          .optional()
          .describe('Target folder under tests/ (e.g. "checkout", "auth")'),
        suitePath: z
          .string()
          .optional()
          .describe('Regression suite path (e.g. "suites/regression.suite.json")'),
      },
    },
    async ({ requirement, appId, domainFolder, suitePath }) => {
      const folder = domainFolder ? `tests/${domainFolder}` : `tests/${appId}`;
      const suite = suitePath ?? `suites/${appId}-regression.suite.json`;
      return {
        messages: [
          {
            role: "user",
            content: {
              type: "text",
              text: [
                `You are building an automated regression suite in qakit for app "${appId}".`,
                ``,
                `## Requirement`,
                requirement,
                ``,
                `## Required Workflow (use qakit MCP tools)`,
                `1. Call \`list_apps\`, \`list_actions(appId: "${appId}")\`, and \`list_assets\`.`,
                `2. Design positive, negative, and edge test cases covering the requirement.`,
                `3. Ensure folder "${folder}" exists via \`create_folder\`.`,
                `4. If the target app is running locally, use \`session_start\` -> \`session_exec("ui.goto")\` -> \`session_snapshot\` to discover real Playwright-native locators, execute & verify every step via \`session_exec\`, and save with \`session_save_yaml\` (using \`mode: "append_case"\` for related cases and \`extractDataFile\` for test data).`,
                `   If working offline, author \`$data\` via \`save_data_file\` and multi-case YAML via \`save_test_asset\`, then verify with \`validate_asset\`.`,
                `5. Register all generated YAML files into "${suite}" via \`add_tests_to_suite\`.`,
                `6. Run the regression suite via \`run_test(targetPath: "${suite}")\` and fix any failures until 100% green.`,
              ].join("\n"),
            },
          },
        ],
      };
    },
  );

  return { server, sessions };
}

export async function startQakitMcpStdioServer(runtime: LoadedQakitRuntime): Promise<void> {
  const { server, sessions } = createQakitMcpServer(runtime);
  const transport = new StdioServerTransport();

  const cleanup = () => {
    void sessions.closeAll();
  };
  process.once("SIGINT", cleanup);
  process.once("SIGTERM", cleanup);

  await server.connect(transport);
}
