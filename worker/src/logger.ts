/*
 * Copyright (c) 2026 ALRIGROUP and its affiliates.
 * Engineered and maintained by ALRI Development.
 *
 * Governed under the ARGLP (ALRI GROUP LICENSE PERMISSIVE).
 */

export type LogLevel = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';

const LEVEL_ORDER: Record<LogLevel, number> = { DEBUG: 10, INFO: 20, WARN: 30, ERROR: 40 };

const minimumLevel = (process.env.OPENDOCS_LOG_LEVEL as LogLevel | undefined) ?? 'INFO';

/** Redacts secrets so tokens can never reach logs. */
export function redact(value: string): string {
  if (value.length <= 6) return '***';
  return `${value.slice(0, 6)}…redacted`;
}

export function redactContext(context: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!context) return context;
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    if (/token|secret|authorization|password/i.test(key) && typeof value === 'string') {
      output[key] = redact(value);
    } else {
      output[key] = value;
    }
  }
  return output;
}

/**
 * Structured ALRI log line:
 * `[UTC] [LEVEL] [OPENDOCS_WORKER] [PID] message {context}`
 */
export function log(level: LogLevel, message: string, context?: Record<string, unknown>): void {
  if (LEVEL_ORDER[level] < LEVEL_ORDER[minimumLevel]) return;

  const timestamp = new Date().toISOString();
  const safeContext = redactContext(context);
  const suffix = safeContext ? ` ${JSON.stringify(safeContext)}` : '';
  const line = `[${timestamp}] [${level}] [OPENDOCS_WORKER] [${process.pid}] ${message}${suffix}`;

  if (level === 'ERROR' || level === 'WARN') {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}
