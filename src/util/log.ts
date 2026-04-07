// Stderr-based, level-gated logger.
//
// IMPORTANT: writes ONLY to stderr. The MCP stdio transport reserves
// stdout for JSON-RPC frames; anything we print to stdout will break the
// protocol. Log level is controlled via the PICGEN_LOG_LEVEL env var.

export type LogLevel = "silent" | "error" | "warn" | "info" | "debug";

const LEVELS: Record<LogLevel, number> = {
  silent: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
};

function parseLevel(value: string | undefined): LogLevel {
  if (!value) return "warn";
  const v = value.toLowerCase() as LogLevel;
  return v in LEVELS ? v : "warn";
}

export class Logger {
  public level: LogLevel;
  // Exposed for tests — swappable sink.
  public sink: (line: string) => void = (line) => {
    process.stderr.write(line + "\n");
  };

  constructor(level?: LogLevel) {
    this.level = level ?? parseLevel(process.env.PICGEN_LOG_LEVEL);
  }

  private emit(level: LogLevel, message: string, extra?: Record<string, unknown>): void {
    if (LEVELS[level] > LEVELS[this.level]) return;
    const suffix = extra ? " " + JSON.stringify(extra) : "";
    this.sink(`[picgen ${level}] ${message}${suffix}`);
  }

  error(message: string, extra?: Record<string, unknown>): void {
    this.emit("error", message, extra);
  }
  warn(message: string, extra?: Record<string, unknown>): void {
    this.emit("warn", message, extra);
  }
  info(message: string, extra?: Record<string, unknown>): void {
    this.emit("info", message, extra);
  }
  debug(message: string, extra?: Record<string, unknown>): void {
    this.emit("debug", message, extra);
  }
}

// Shared default instance. Tests can import Logger directly for isolation.
export const log = new Logger();
