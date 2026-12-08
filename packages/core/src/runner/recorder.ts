import fs from "node:fs/promises";
import path from "node:path";
import { stringify as stringifyYaml } from "yaml";
import { resolveSafePath } from "../security/path-guard.js";
import type { YamlStep, YamlTestCase } from "../spec/schemas.js";

export interface RecordedStep {
  readonly name?: string;
  readonly action: string;
  readonly with?: Record<string, unknown>;
  readonly saveAs?: string;
}

/**
 * Records verified registered-action calls during an interactive or MCP session
 * and serializes them into a clean declarative YAML test case.
 */
export class SessionRecorder {
  private readonly steps: RecordedStep[] = [];

  constructor(
    public readonly app: string,
    public readonly dataPath?: string,
  ) {}

  record(step: RecordedStep): void {
    const cleanStep: RecordedStep = {
      ...(step.name ? { name: step.name } : {}),
      action: step.action,
      ...(step.with && Object.keys(step.with).length > 0 ? { with: step.with } : {}),
      ...(step.saveAs ? { saveAs: step.saveAs } : {}),
    };
    this.steps.push(cleanStep);
  }

  getSteps(): readonly RecordedStep[] {
    return this.steps;
  }

  undoLastStep(): RecordedStep | undefined {
    return this.steps.pop();
  }

  reset(): void {
    this.steps.length = 0;
  }

  toYaml(meta: {
    name: string;
    description?: string;
    tags?: string[];
    dataPathOverride?: string;
  }): string {
    const resolvedDataField = meta.dataPathOverride ?? this.dataPath;
    const doc: Record<string, unknown> = {
      name: meta.name,
      app: this.app,
      ...(meta.description ? { description: meta.description } : {}),
      ...(resolvedDataField ? { data: resolvedDataField } : {}),
      ...(meta.tags && meta.tags.length > 0 ? { tags: meta.tags } : {}),
      steps: this.steps as YamlStep[],
    };
    return stringifyYaml(doc, { indent: 2 });
  }

  async saveToFile(
    workspaceRoot: string,
    relativePath: string,
    meta: { name: string; description?: string; tags?: string[] },
  ): Promise<{ filePath: string; yaml: string }> {
    if (this.steps.length === 0) {
      throw new Error(
        "Cannot save YAML: no verified steps have been recorded in this session yet.",
      );
    }
    if (!/\.ya?ml$/i.test(relativePath)) {
      throw new Error(
        `Invalid YAML path "${relativePath}": file must end with .yaml or .yml. Hint: save recorded test cases under e.g. "tests/my-flow.yaml".`,
      );
    }
    const safePath = resolveSafePath(workspaceRoot, relativePath);
    let dataPathOverride: string | undefined;
    if (this.dataPath) {
      const safeDataAbs = resolveSafePath(workspaceRoot, this.dataPath);
      const rel = path.relative(path.dirname(safePath), safeDataAbs).replaceAll("\\", "/");
      dataPathOverride = rel.startsWith(".") ? rel : `./${rel}`;
    }
    const yaml = this.toYaml({ ...meta, dataPathOverride });
    await fs.mkdir(path.dirname(safePath), { recursive: true });
    await fs.writeFile(safePath, yaml, "utf8");
    return { filePath: safePath, yaml };
  }
}

export type { YamlTestCase };
