import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { redactSecrets, type SuiteRunResult, type TestRunResult } from "@qakit-pw/core";

export interface StoredRunRecord {
  readonly id: string;
  readonly timestamp: string;
  readonly kind: "suite" | "test";
  readonly name: string;
  readonly filePath: string;
  readonly status: "passed" | "failed";
  readonly durationMs: number;
  readonly passedCount: number;
  readonly failedCount: number;
  readonly result: SuiteRunResult | TestRunResult;
}

const MAX_HISTORY = 50;

export class StudioHistoryStore {
  private readonly filePath: string;

  constructor(workspaceRoot: string) {
    this.filePath = path.join(workspaceRoot, ".qakit", "history.json");
  }

  async list(): Promise<StoredRunRecord[]> {
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as StoredRunRecord[]) : [];
    } catch {
      return [];
    }
  }

  async append(result: SuiteRunResult | TestRunResult): Promise<StoredRunRecord> {
    const isSuite = "results" in result;
    const record: StoredRunRecord = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      kind: isSuite ? "suite" : "test",
      name: result.name,
      filePath: result.filePath,
      status: result.status,
      durationMs: result.durationMs,
      passedCount: isSuite ? result.passedCount : result.status === "passed" ? 1 : 0,
      failedCount: isSuite ? result.failedCount : result.status === "failed" ? 1 : 0,
      result,
    };

    const safeRecord = redactSecrets(record);
    const existing = await this.list();
    const next = [safeRecord, ...existing].slice(0, MAX_HISTORY);
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(next, null, 2), "utf8");
    return safeRecord;
  }

  async clear(): Promise<void> {
    await fs.rm(this.filePath, { force: true });
  }
}
