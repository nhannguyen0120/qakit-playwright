import type { CapabilityId } from "../actions/types.js";
import type { SuiteRunResult } from "./suite-runner.js";
import type { StepResult, TestRunResult } from "./test-runner.js";

export type RunEvent =
  | {
      readonly type: "suite:start";
      readonly runId?: string;
      readonly suiteName: string;
      readonly totalTests: number;
      readonly workers: number;
    }
  | {
      readonly type: "test:start";
      readonly runId?: string;
      readonly name: string;
      readonly app: string;
      readonly filePath: string;
      readonly workerId: string;
      readonly sessionId: string;
    }
  | {
      readonly type: "step:start";
      readonly runId?: string;
      readonly testName: string;
      readonly workerId: string;
      readonly sessionId: string;
      readonly stepIndex: number;
      readonly action: string;
      readonly capability?: CapabilityId;
      readonly phase: "beforeSteps" | "steps" | "afterSteps";
    }
  | {
      readonly type: "step:end";
      readonly runId?: string;
      readonly testName: string;
      readonly workerId: string;
      readonly sessionId: string;
      readonly capability?: CapabilityId;
      readonly phase: "beforeSteps" | "steps" | "afterSteps";
      readonly step: StepResult;
    }
  | {
      readonly type: "test:end";
      readonly result: TestRunResult;
    }
  | {
      readonly type: "suite:end";
      readonly result: SuiteRunResult;
    };

export type RunEventListener = (event: RunEvent) => void;
