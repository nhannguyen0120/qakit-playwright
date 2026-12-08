export type QakitErrorCode =
  | "VALIDATION_ERROR"
  | "ACTION_NOT_FOUND"
  | "SCOPE_VIOLATION"
  | "DATA_RESOLUTION_ERROR"
  | "SECURITY_ERROR"
  | "UI_ACTION_ERROR"
  | "API_ACTION_ERROR"
  | "DB_ACTION_ERROR"
  | "TIMEOUT_ERROR"
  | "SESSION_ERROR"
  | "CONFIG_ERROR";

export interface QakitErrorDetails {
  readonly code: QakitErrorCode;
  readonly message: string;
  readonly hint?: string;
  readonly filePath?: string;
  readonly stepIndex?: number;
  readonly actionId?: string;
  readonly locator?: string;
  readonly workerId?: string;
  readonly sessionId?: string;
  readonly cause?: unknown;
}

/**
 * Structured, human-readable error carrying full execution context
 * (code, file path, step index, action, locator, worker/session, and fix hint).
 */
export class QakitError extends Error {
  public readonly code: QakitErrorCode;
  public readonly rawMessage: string;
  public readonly hint?: string;
  public readonly filePath?: string;
  public readonly stepIndex?: number;
  public readonly actionId?: string;
  public readonly locator?: string;
  public readonly workerId?: string;
  public readonly sessionId?: string;

  constructor(details: QakitErrorDetails) {
    super(QakitError.formatMessage(details), { cause: details.cause });
    this.name = "QakitError";
    this.code = details.code;
    this.rawMessage = details.message;
    this.hint = details.hint;
    this.filePath = details.filePath;
    this.stepIndex = details.stepIndex;
    this.actionId = details.actionId;
    this.locator = details.locator;
    this.workerId = details.workerId;
    this.sessionId = details.sessionId;
  }

  private static formatMessage(d: QakitErrorDetails): string {
    const contextParts: string[] = [`[${d.code}]`];
    if (d.workerId) contextParts.push(`[${d.workerId}]`);
    if (d.filePath) contextParts.push(`file="${d.filePath}"`);
    if (d.stepIndex !== undefined) contextParts.push(`step=#${d.stepIndex + 1}`);
    if (d.actionId) contextParts.push(`action="${d.actionId}"`);
    if (d.locator) contextParts.push(`locator=${d.locator}`);

    const lines = [`${contextParts.join(" ")} ${d.message}`];
    if (d.hint) {
      lines.push(`  Hint: ${d.hint}`);
    }
    return lines.join("\n");
  }
}

export function isTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    err.name === "TimeoutError" ||
    /timeout \d+ms exceeded/i.test(err.message) ||
    /timed out/i.test(err.message)
  );
}

/**
 * Wraps any thrown error into a rich `QakitError` while preserving existing
 * `QakitError` metadata (and upgrading timeout errors automatically).
 */
export function wrapError(
  err: unknown,
  fallback: Omit<QakitErrorDetails, "message" | "cause">,
): QakitError {
  if (err instanceof QakitError) {
    // Enrich missing runner context without double-formatting message or Hint
    return new QakitError({
      code: err.code,
      message: err.rawMessage,
      hint: err.hint ?? fallback.hint,
      filePath: err.filePath ?? fallback.filePath,
      stepIndex: err.stepIndex ?? fallback.stepIndex,
      actionId: err.actionId ?? fallback.actionId,
      locator: err.locator ?? fallback.locator,
      workerId: err.workerId ?? fallback.workerId,
      sessionId: err.sessionId ?? fallback.sessionId,
      cause: err.cause ?? err,
    });
  }

  const rawMessage = err instanceof Error ? err.message : String(err);
  const code: QakitErrorCode = isTimeoutError(err) ? "TIMEOUT_ERROR" : fallback.code;
  const hint =
    code === "TIMEOUT_ERROR"
      ? (fallback.hint ??
        "Element or request timed out. Verify the selector/URL or increase timeoutMs.")
      : fallback.hint;

  return new QakitError({
    ...fallback,
    code,
    message: rawMessage,
    hint,
    cause: err,
  });
}
