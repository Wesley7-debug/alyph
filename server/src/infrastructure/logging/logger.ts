import { inspect } from "node:util";
import { env } from "../../config/env";

export type LogLevel = "debug" | "info" | "warn" | "error";
export type LogMeta = Record<string, unknown>;

const priorities: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const colors: Record<LogLevel, string> = {
  debug: "\x1b[90m",
  info: "\x1b[36m",
  warn: "\x1b[33m",
  error: "\x1b[31m",
};

const reset = "\x1b[0m";

export interface Logger {
  debug(message: string, meta?: LogMeta): void;
  info(message: string, meta?: LogMeta): void;
  warn(message: string, meta?: LogMeta): void;
  error(message: string, meta?: LogMeta): void;
  child(bindings: LogMeta): Logger;
}

function shouldLog(level: LogLevel): boolean {
  return priorities[level] >= priorities[env.LOG_LEVEL];
}

function normalizeMeta(meta?: LogMeta): LogMeta | undefined {
  if (!meta) return undefined;

  const normalized: LogMeta = {};

  for (const [key, value] of Object.entries(meta)) {
    normalized[key] =
      value instanceof Error
        ? { name: value.name, message: value.message, stack: value.stack }
        : value;
  }

  return normalized;
}

function write(level: LogLevel, message: string, meta?: LogMeta): void {
  if (!shouldLog(level)) return;

  const timestamp = new Date().toISOString();
  const normalized = normalizeMeta(meta);
  const stream = level === "error" ? process.stderr : process.stdout;

  if (env.isProd) {
    stream.write(
      `${JSON.stringify({ timestamp, level, message, ...normalized })}\n`,
    );
    return;
  }

  const prefix = `${colors[level]}${level.toUpperCase().padEnd(5)}${reset}`;
  const details =
    normalized && Object.keys(normalized).length > 0
      ? ` ${inspect(normalized, { colors: true, depth: 5, breakLength: 120 })}`
      : "";

  stream.write(`${prefix} ${timestamp} ${message}${details}\n`);
}

function createLogger(bindings: LogMeta = {}): Logger {
  const merge = (meta?: LogMeta): LogMeta => ({ ...bindings, ...meta });

  return {
    debug: (message, meta) => write("debug", message, merge(meta)),
    info: (message, meta) => write("info", message, merge(meta)),
    warn: (message, meta) => write("warn", message, merge(meta)),
    error: (message, meta) => write("error", message, merge(meta)),
    child: (extra) => createLogger(merge(extra)),
  };
}

export const logger = createLogger();
