import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
  type StepResult as AllureSdkStepResult,
  type TestResult as AllureSdkTestResult,
  type Attachment,
  ContentType,
  LabelName,
  type Parameter,
  Stage,
  Status,
} from "allure-js-commons";
import {
  FileSystemWriter,
  getFrameworkLabel,
  getThreadLabel,
  md5,
} from "allure-js-commons/sdk/reporter";
import { redactSecrets } from "../security/secret-redactor.js";
import type { SuiteRunResult } from "./suite-runner.js";
import type { StepResult, TestRunResult } from "./test-runner.js";

export interface WriteAllureOptions {
  readonly envName?: string;
  /** When true, clears existing files in `outputDir` before writing fresh results. */
  readonly clean?: boolean;
}

export interface WriteAllureSummary {
  readonly outputDir: string;
  readonly resultCount: number;
  readonly attachmentCount: number;
  readonly resultFiles: string[];
}

function formatParamValue(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val;
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

async function attachFile(
  writer: FileSystemWriter,
  sourcePath: string,
  ext: string,
  name: string,
  type: ContentType | string,
): Promise<Attachment | undefined> {
  try {
    await fs.access(sourcePath);
    const distFileName = `${crypto.randomUUID()}-attachment.${ext}`;
    writer.writeAttachmentFromPath(distFileName, sourcePath);
    return { name, source: distFileName, type };
  } catch {
    return undefined;
  }
}

function attachJson(writer: FileSystemWriter, name: string, payload: unknown): Attachment {
  const distFileName = `${crypto.randomUUID()}-attachment.json`;
  const safePayload = redactSecrets(payload);
  writer.writeAttachment(distFileName, Buffer.from(JSON.stringify(safePayload, null, 2), "utf8"));
  return { name, source: distFileName, type: ContentType.JSON };
}

async function mapStepToAllure(
  writer: FileSystemWriter,
  step: StepResult,
  phasePrefix: string,
  cursorMs: number,
): Promise<{ allureStep: AllureSdkStepResult; nextCursorMs: number; attachmentCount: number }> {
  const start = step.startedAt ?? cursorMs;
  const stop = start + Math.max(0, step.durationMs);
  const safeInput = redactSecrets(step.input ?? {});
  const parameters: Parameter[] = Object.entries(safeInput).map(([k, v]) => ({
    name: k,
    value: formatParamValue(v),
  }));
  if (step.capability) {
    parameters.push({ name: "capability", value: step.capability });
  }

  const attachments: Attachment[] = [];
  if (step.report) {
    attachments.push(attachJson(writer, `Step Report (${step.report.kind})`, step.report));
  }
  if (step.output !== undefined) {
    attachments.push(attachJson(writer, "Step Output", step.output));
  }
  if (step.screenshotPath) {
    const shot = await attachFile(
      writer,
      step.screenshotPath,
      "png",
      `Step #${step.index + 1} Screenshot`,
      ContentType.PNG,
    );
    if (shot) attachments.push(shot);
  }

  const label = `${phasePrefix}#${step.index + 1} ${step.action}${step.name ? ` — ${step.name}` : ""}`;
  const allureStep: AllureSdkStepResult = {
    name: label,
    status:
      step.status === "passed"
        ? Status.PASSED
        : step.status === "skipped"
          ? Status.SKIPPED
          : Status.FAILED,
    stage: Stage.FINISHED,
    start,
    stop,
    parameters,
    attachments,
    steps: [],
    statusDetails: step.error
      ? {
          message: step.error,
          ...(step.errorCode ? { trace: `[${step.errorCode}] ${step.error}` } : {}),
        }
      : {},
  };
  return { allureStep, nextCursorMs: stop, attachmentCount: attachments.length };
}

/**
 * Writes official Allure 2/3 results using `allure-js-commons` (`FileSystemWriter`),
 * attaching screenshots, Playwright traces (`.zip`), redacted step inputs/outputs,
 * defect categories, and environment metadata.
 */
export async function writeAllureResults(
  result: TestRunResult | SuiteRunResult,
  outputDir: string,
  options: WriteAllureOptions = {},
): Promise<WriteAllureSummary> {
  const absOut = path.resolve(outputDir);
  if (options.clean) {
    await fs.rm(absOut, { recursive: true, force: true });
  }
  await fs.mkdir(absOut, { recursive: true });

  const writer = new FileSystemWriter({ resultsDir: absOut });
  const isSuite = "results" in result;
  const tests = isSuite ? result.results : [result];
  const suiteName = result.name;
  const now = Date.now();
  const resultFiles: string[] = [];
  let attachmentCount = 0;

  for (const tc of tests) {
    const uuid = crypto.randomUUID();
    const start = tc.startedAt ?? Math.max(0, now - tc.durationMs);
    const stop = start + Math.max(0, tc.durationMs);
    let cursor = start;

    const allureSteps: AllureSdkStepResult[] = [];
    for (const s of tc.beforeSteps ?? []) {
      const mapped = await mapStepToAllure(writer, s, "[BEFORE] ", cursor);
      allureSteps.push(mapped.allureStep);
      cursor = mapped.nextCursorMs;
      attachmentCount += mapped.attachmentCount;
    }
    for (const s of tc.steps) {
      const mapped = await mapStepToAllure(writer, s, "", cursor);
      allureSteps.push(mapped.allureStep);
      cursor = mapped.nextCursorMs;
      attachmentCount += mapped.attachmentCount;
    }
    for (const s of tc.afterSteps ?? []) {
      const mapped = await mapStepToAllure(writer, s, "[AFTER] ", cursor);
      allureSteps.push(mapped.allureStep);
      cursor = mapped.nextCursorMs;
      attachmentCount += mapped.attachmentCount;
    }

    const attachments: Attachment[] = [];
    if (tc.artifacts?.screenshotPath) {
      const att = await attachFile(
        writer,
        tc.artifacts.screenshotPath,
        "png",
        "Failure Screenshot",
        ContentType.PNG,
      );
      if (att) {
        attachments.push(att);
        attachmentCount++;
      }
    }
    if (tc.artifacts?.tracePath) {
      const att = await attachFile(
        writer,
        tc.artifacts.tracePath,
        "zip",
        "Playwright Trace (.zip)",
        "application/zip",
      );
      if (att) {
        attachments.push(att);
        attachmentCount++;
      }
    }

    const failedStep =
      tc.beforeSteps?.find((s) => s.status === "failed") ??
      tc.steps.find((s) => s.status === "failed") ??
      tc.afterSteps?.find((s) => s.status === "failed");

    const fullName = `${tc.app}.${tc.name}`;
    const allSkipped =
      tc.status === "skipped" ||
      (tc.steps.length > 0 && tc.steps.every((s) => s.status === "skipped"));
    const allureResult: AllureSdkTestResult = {
      uuid,
      historyId: md5(`${tc.app}::${tc.filePath}::${tc.name}`),
      testCaseId: md5(fullName),
      fullName,
      name: tc.name,
      status: allSkipped ? Status.SKIPPED : tc.status === "passed" ? Status.PASSED : Status.FAILED,
      stage: Stage.FINISHED,
      start,
      stop,
      labels: [
        getFrameworkLabel("qakit"),
        { name: LabelName.LANGUAGE, value: "typescript" },
        getThreadLabel(tc.workerId),
        { name: LabelName.SUITE, value: suiteName },
        { name: LabelName.FEATURE, value: tc.app },
      ],
      links: [],
      parameters: [],
      steps: allureSteps,
      attachments,
      statusDetails: failedStep?.error
        ? {
            message: failedStep.error,
            ...(failedStep.errorCode
              ? { trace: `[${failedStep.errorCode}] ${failedStep.error}` }
              : {}),
          }
        : {},
    };

    writer.writeResult(allureResult);
    resultFiles.push(`${uuid}-result.json`);
  }

  writer.writeCategoriesDefinitions([
    {
      name: "Locator & Timeout Defects",
      matchedStatuses: [Status.FAILED, Status.BROKEN],
      messageRegex: ".*(Timeout|waiting for locator|strict mode violation).*",
    },
    {
      name: "API & Assertion Defects",
      matchedStatuses: [Status.FAILED],
      messageRegex: ".*(expect|status|assert|API_ACTION_ERROR).*",
    },
    {
      name: "Validation & Config Errors",
      matchedStatuses: [Status.FAILED, Status.BROKEN],
      messageRegex: ".*(VALIDATION_ERROR|CONFIG_ERROR|Missing \\$).*",
    },
    {
      name: "Security & Performance Gate Failures",
      matchedStatuses: [Status.FAILED],
      messageRegex: ".*(security\\.|perf\\.|CVSS|p95|LCP|CLS|INP|Nuclei|CORS|CSP|AuthZ|IDOR).*",
    },
  ]);

  const safeEnvName = (options.envName ?? "default").replace(/[\r\n]+/g, " ").trim();
  writer.writeEnvironmentInfo({
    Framework: "qakit (Playwright Keyword-Driven)",
    Node: process.version,
    Platform: process.platform,
    Environment: safeEnvName,
  });

  return {
    outputDir: absOut,
    resultCount: resultFiles.length,
    attachmentCount,
    resultFiles,
  };
}
