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
  readonly status: "passed" | "failed" | "skipped";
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
      if (!Array.isArray(parsed)) return [];
      // Self-heal legacy history entries where passedCount/failedCount may have been redacted
      return parsed.map((item) => {
        const rec = item as StoredRunRecord;
        if (typeof rec.passedCount === "number" && typeof rec.failedCount === "number") {
          return rec;
        }
        const isSuite = rec.result && "results" in rec.result;
        const passedCount = isSuite
          ? Number((rec.result as SuiteRunResult).passedCount) || 0
          : rec.status === "passed"
            ? 1
            : 0;
        const failedCount = isSuite
          ? Number((rec.result as SuiteRunResult).failedCount) || 0
          : rec.status === "failed"
            ? 1
            : 0;
        return { ...rec, passedCount, failedCount };
      });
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

  async remove(id: string): Promise<boolean> {
    const existing = await this.list();
    const next = existing.filter((r) => r.id !== id);
    if (next.length === existing.length) return false;
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(next, null, 2), "utf8");
    return true;
  }

  async clear(): Promise<void> {
    await fs.rm(this.filePath, { force: true });
  }
}
