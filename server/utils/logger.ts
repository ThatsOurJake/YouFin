import fs from "node:fs";
import path from "node:path";
import { LOG_LEVEL } from "../config";

const validLogLevels = ["debug", "info", "warn", "error"] as const;
type LogLevels = (typeof validLogLevels)[number];

const logLevelMap: Record<LogLevels, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

// biome-ignore lint/suspicious/noExplicitAny: Matches logger types
const consoleLogMap: Record<LogLevels, (...data: any[]) => void> = {
  debug: console.debug,
  info: console.info,
  error: console.error,
  warn: console.warn,
};

interface BuilderOptions {
  location: string;
}

interface LogInput {
  message: string;
  stack?: string | undefined;
}

interface LogOpts {
  logToFilePath?: string;
}

const isValidLogLevel = (level: unknown): level is LogLevels => {
  if (typeof level !== "string") {
    return false;
  }

  return validLogLevels.includes(level as LogLevels);
};

export const loggerBuilder = ({ location }: BuilderOptions) => {
  const logLevel: LogLevels = isValidLogLevel(LOG_LEVEL) ? LOG_LEVEL : "info";
  const globalLogLevelNumber = logLevelMap[logLevel];

  const log = (
    logLevel: LogLevels,
    { message, stack }: LogInput,
    opts?: LogOpts,
  ) => {
    const logLevelNumber = logLevelMap[logLevel];

    if (logLevelNumber < globalLogLevelNumber) {
      return;
    }

    const func = consoleLogMap[logLevel];
    const timestamp = new Date().toISOString();

    const msgParts = [
      `[${location}] | ${logLevel} | ${timestamp} | ${message}`,
    ];

    if (stack) {
      msgParts.push(stack);
    }

    const msg = msgParts.join("\n");

    func(msg);

    if (opts?.logToFilePath) {
      const parentDir = path.dirname(opts.logToFilePath);
      fs.mkdirSync(parentDir, { recursive: true });
      fs.appendFileSync(opts.logToFilePath, msg);
    }
  };

  const debug = (input: LogInput, opts?: LogOpts) => log("debug", input, opts);
  const info = (input: LogInput, opts?: LogOpts) => log("info", input, opts);
  const warn = (input: LogInput, opts?: LogOpts) => log("warn", input, opts);
  const error = (input: LogInput, opts?: LogOpts) => log("error", input, opts);

  return {
    debug,
    info,
    warn,
    error,
  };
};
