import crypto from "node:crypto";

export interface WorkerSlot {
  readonly workerIndex: number;
  readonly workerId: string;
  readonly sessionId: string;
  readonly itemIndex: number;
}

export interface WorkerPoolOptions<TItem, TResult> {
  readonly items: readonly TItem[];
  readonly workers: number;
  readonly stopOnFailure?: boolean;
  readonly isFailure?: (result: TResult) => boolean;
  readonly task: (item: TItem, slot: WorkerSlot) => Promise<TResult>;
}

/**
 * Executes items concurrently across `N` isolated worker slots.
 * Each execution receives a distinct `workerId` and `sessionId`,
 * respects `stopOnFailure` across workers, and returns results in original order.
 */
export async function runWorkerPool<TItem, TResult>(
  options: WorkerPoolOptions<TItem, TResult>,
): Promise<TResult[]> {
  const { items, stopOnFailure = false, isFailure, task } = options;
  if (items.length === 0) return [];

  const concurrency = Math.max(1, Math.min(options.workers, items.length));
  const orderedResults: Array<TResult | undefined> = new Array(items.length).fill(undefined);
  let nextIndex = 0;
  let stopped = false;

  const runWorker = async (workerIndex: number): Promise<void> => {
    const workerId = `worker-${workerIndex + 1}`;
    while (true) {
      if (stopped) return;
      const currentIndex = nextIndex++;
      if (currentIndex >= items.length) return;

      const item = items[currentIndex]!;
      const sessionId = crypto.randomUUID();
      let result: TResult;
      try {
        result = await task(item, {
          workerIndex,
          workerId,
          sessionId,
          itemIndex: currentIndex,
        });
      } catch (err) {
        stopped = true;
        throw err;
      }

      orderedResults[currentIndex] = result;
      if (stopOnFailure && isFailure?.(result)) {
        stopped = true;
      }
    }
  };

  const settled = await Promise.allSettled(
    Array.from({ length: concurrency }, (_, idx) => runWorker(idx)),
  );
  const firstRejection = settled.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (firstRejection) {
    throw firstRejection.reason;
  }
  return orderedResults.filter((r): r is TResult => r !== undefined);
}
