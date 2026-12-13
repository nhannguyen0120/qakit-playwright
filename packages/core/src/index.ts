export { createBuiltinGlobalActions } from "./actions/builtins.js";
export { createApiGlobalActions } from "./actions/builtins-api.js";
export { createDbGlobalActions } from "./actions/builtins-db.js";
export { createUiGlobalActions } from "./actions/builtins-ui.js";
export { defineAction } from "./actions/define-action.js";
export {
  ArtifactOptionsSchema,
  ClickOptionsSchema,
  DbQueryOptionsSchema,
  HttpAuthSchema,
  HttpRequestOptionsSchema,
  MobileTargetSchema,
  ScreenshotOptionsSchema,
  SecurityBaseSchema,
  SecuritySeveritySchema,
  TimeoutRetrySchema,
} from "./actions/options/index.js";
export { ActionRegistry, inferActionCapability } from "./actions/registry.js";
export type {
  ActionContext,
  ActionDefinition,
  ActionRiskLevel,
  ActionSchemaMetadata,
  ApiAdapter,
  ApiRequestOptions,
  ApiResponseSnapshot,
  CapabilityId,
  CookieInput,
  DbAdapter,
  DbColumnInfo,
  DbDialect,
  DomainPack,
  MockRouteResponse,
  QakitPlugin,
  SecurityFinding,
  SecuritySeverity,
  StepReportKind,
  StepReportPayload,
  UiAdapter,
} from "./actions/types.js";

export { PlaywrightApiAdapter } from "./adapters/api-adapter.js";
export { ReadOnlySqliteAdapter } from "./adapters/db-adapter.js";
export {
  type AriaRole,
  formatLocator,
  LocatorBuilder,
  type LocatorDescriptor,
  LocatorDescriptorSchema,
  type LocatorInput,
  LocatorInputSchema,
  resolveAppiumLocator,
  resolvePlaywrightLocator,
} from "./adapters/locator-builder.js";
export {
  type BrowserEngineName,
  getPlaywrightExecutablePath,
  type LaunchBrowserOptions,
  launchPlaywrightSession,
  launchSharedBrowser,
  type ManagedBrowserSession,
  PlaywrightUiAdapter,
} from "./adapters/ui-adapter.js";
export {
  type AppTargetConfig,
  type BrowserContextConfig,
  createRuntimeFromConfig,
  defineConfig,
  defineDomainPack,
  type EnvironmentOverride,
  type LoadedQakitRuntime,
  loadQakitConfig,
  loadWorkspaceDotEnv,
  parseDotEnv,
  type QakitConfig,
} from "./config.js";
export { loadDataModule } from "./data/loader.js";
export { type ResolutionScope, resolveTemplateValue, type StepLocation } from "./data/resolver.js";
export {
  isTimeoutError,
  QakitError,
  type QakitErrorCode,
  type QakitErrorDetails,
  wrapError,
} from "./errors.js";
export {
  DEFAULT_LIMITS,
  HARD_LIMIT_CAPS,
  NEVER_UNLOCKABLE_NUCLEI_TAGS,
  type QakitLimits,
  type ResolvedLimits,
  resolveLimits,
  validateLimitsConfig,
} from "./limits.js";
export {
  type LogEntry,
  type LoggerContext,
  type LogLevel,
  type LogSink,
  QakitLogger,
  type SystemLayer,
} from "./logger.js";
export {
  type WriteAllureOptions,
  type WriteAllureSummary,
  writeAllureResults,
} from "./runner/allure.js";
export type { RunEvent, RunEventListener } from "./runner/events.js";
export { type RecordedStep, SessionRecorder } from "./runner/recorder.js";
export {
  formatConsoleReport,
  formatHtmlReport,
  formatJsonReport,
  formatJunitXmlReport,
  formatSarifReport,
} from "./runner/reporter.js";
export {
  parseShardSpec,
  type RunSuiteOptions,
  runTestSuiteFile,
  type ShardSpec,
  type SuiteRunResult,
} from "./runner/suite-runner.js";
export {
  type ExpandedDataDrivenCase,
  expandDataDrivenTestCase,
  type RunTestOptions,
  runTestAssetFile,
  runTestCase,
  runTestFile,
  type StepResult,
  type TestArtifacts,
  type TestRunResult,
  type TraceMode,
} from "./runner/test-runner.js";
export {
  runWorkerPool,
  type WorkerPoolOptions,
  type WorkerSlot,
} from "./runner/worker-pool.js";
export { resolveSafePath } from "./security/path-guard.js";
export { redactSecrets } from "./security/secret-redactor.js";
export { assertReadOnlySql } from "./security/sql-guard.js";
export { assertAllowedTargetUrl, checkCommandAvailable } from "./security/target-guard.js";
export {
  loadJsonTestSuite,
  loadYamlTestAsset,
  loadYamlTestCase,
  parseJsonTestSuite,
  parseYamlTestAsset,
  parseYamlTestCase,
} from "./spec/parser.js";
export {
  expandYamlAssetToTestCases,
  exportJsonSuiteJsonSchema,
  exportYamlTestCaseJsonSchema,
  isMultiCaseAsset,
  type JsonTestSuite,
  JsonTestSuiteSchema,
  type YamlMultiCaseAsset,
  YamlMultiCaseAssetSchema,
  type YamlNestedCase,
  YamlNestedCaseSchema,
  type YamlStep,
  YamlStepSchema,
  type YamlTestAsset,
  YamlTestAssetSchema,
  type YamlTestCase,
  YamlTestCaseSchema,
} from "./spec/schemas.js";
export {
  addTestsToSuiteFile,
  computeRelativeAssetPath,
  createWorkspaceFolder,
  deleteWorkspaceAsset,
  listWorkspaceAssets,
  type MoveAssetResult,
  moveOrRenameWorkspaceAsset,
  runTestFolder,
  saveYamlTestAssetFile,
  type WorkspaceAssetsIndex,
  type WorkspaceTreeNode,
} from "./workspace/asset-manager.js";
