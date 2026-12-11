import { redactSecrets } from "./security/secret-redactor.js";

export type LogLevel = "debug" | "info" | "warn" | "error" | "silent";

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  silent: 100,
};

export type SystemLayer = "core" | "plugin" | "studio" | "mcp" | "cli";

export interface LoggerContext {
  readonly runId?: string;
  readonly layer?: SystemLayer;
  readonly capability?: string;
  readonly workerId?: string;
  readonly sessionId?: string;
  readonly appId?: string;
  readonly actionId?: string;
  readonly stepIndex?: number;
}

export interface LogEntry {
  readonly timestamp: string;
  readonly level: Exclude<LogLevel, "silent">;
  readonly message: string;
  readonly context: LoggerContext;
  readonly meta?: Record<string, unknown>;
}

export type LogSink = (entry: LogEntry, formattedLine: string) => void;

/**
 * Structured, secret-redacting logger with worker/session scoping.
 * Defaults to `stderr` so CLI JSON/JUnit output and MCP `stdout` streams stay clean.
 */
export class QakitLogger {
  constructor(
    private readonly level: LogLevel = "info",
    private readonly context: LoggerContext = {},
    private readonly sink: LogSink = (_entry, line) => {
      process.stderr.write(`${line}\n`);
    },
  ) {}

  child(extra: LoggerContext): QakitLogger {
    return new QakitLogger(this.level, { ...this.context, ...extra }, this.sink);
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    this.emit("debug", message, meta);
  }

  info(message: string, meta?: Record<string, unknown>): void {
    this.emit("info", message, meta);
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    this.emit("warn", message, meta);
  }

  error(message: string, meta?: Record<string, unknown>): void {
    this.emit("error", message, meta);
  }

  private emit(
    level: Exclude<LogLevel, "silent">,
    message: string,
    meta?: Record<string, unknown>,
  ): void {
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[this.level]) return;

    const timestamp = new Date().toISOString();
    const safeMeta = meta ? redactSecrets(meta) : undefined;
    const entry: LogEntry = {
      timestamp,
      level,
      message,
      context: this.context,
      ...(safeMeta ? { meta: safeMeta } : {}),
    };

    const tags: string[] = [level.toUpperCase()];
    if (this.context.runId) tags.push(`run:${this.context.runId.slice(0, 8)}`);
    if (this.context.layer) tags.push(this.context.layer);
    if (this.context.capability) tags.push(`cap:${this.context.capability}`);
    if (this.context.workerId) tags.push(this.context.workerId);
    if (this.context.sessionId) tags.push(`sid:${this.context.sessionId.slice(0, 8)}`);
    if (this.context.appId) tags.push(this.context.appId);
    if (this.context.actionId) {
      tags.push(
        this.context.stepIndex !== undefined
          ? `#${this.context.stepIndex + 1}:${this.context.actionId}`
          : this.context.actionId,
      );
    }

    const metaSuffix = safeMeta ? ` ${JSON.stringify(safeMeta)}` : "";
    const formattedLine = `${timestamp} [${tags.join(" | ")}] ${message}${metaSuffix}`;
    this.sink(entry, formattedLine);
  }
}
