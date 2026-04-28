/**
 * @license MIT
 * Copyright (c) 2025 shenjie002
 * This file is part of Agent V8 Runtime (Open Source Core).
 */
type LogLevel = "debug" | "info" | "warn" | "error";

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const LEVEL_COLORS: Record<LogLevel, string> = {
  debug: "\x1b[90m",  // gray
  info: "\x1b[36m",   // cyan
  warn: "\x1b[33m",   // yellow
  error: "\x1b[31m",  // red
};

const RESET = "\x1b[0m";

/**
 * 结构化日志
 * 支持模块标签 + 日志级别过滤
 */
export class Logger {
  private level: LogLevel;

  constructor(level: LogLevel = "info") {
    this.level = level;
  }

  public setLevel(level: LogLevel): void {
    this.level = level;
  }

  public debug(tag: string, msg: string, ...args: any[]): void {
    this.log("debug", tag, msg, ...args);
  }

  public info(tag: string, msg: string, ...args: any[]): void {
    this.log("info", tag, msg, ...args);
  }

  public warn(tag: string, msg: string, ...args: any[]): void {
    this.log("warn", tag, msg, ...args);
  }

  public error(tag: string, msg: string, ...args: any[]): void {
    this.log("error", tag, msg, ...args);
  }

  private log(level: LogLevel, tag: string, msg: string, ...args: any[]): void {
    if (LEVEL_ORDER[level] < LEVEL_ORDER[this.level]) return;

    const ts = new Date().toISOString().slice(11, 23);
    const color = LEVEL_COLORS[level];
    const prefix = `${color}[${ts}] [${level.toUpperCase().padEnd(5)}]${RESET} [${tag}]`;

    if (args.length > 0) {
      console.log(prefix, msg, ...args);
    } else {
      console.log(prefix, msg);
    }
  }
}

// 全局单例
let globalLogger: Logger | null = null;

export function getLogger(level?: LogLevel): Logger {
  if (!globalLogger) {
    globalLogger = new Logger(level || "info");
  } else if (level) {
    globalLogger.setLevel(level);
  }
  return globalLogger;
}
