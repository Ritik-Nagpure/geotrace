import type { AppLogLevel } from "@/types/geoorbit";

const LEVEL_WEIGHT: Record<AppLogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SENSITIVE_KEY_RE =
  /pass(word)?|token|secret|authorization|cookie|api[-_]?key|data[-_]?base64|service[-_]?role/i;

export interface LogEntryInput {
  level: AppLogLevel;
  event: string;
  message: string;
  requestId?: string | null;
  userId?: string | null;
  route?: string | null;
  durationMs?: number | null;
  meta?: Record<string, unknown> | null;
  error?: unknown;
}

export interface StructuredLogPayload {
  timestamp: string;
  level: AppLogLevel;
  service: string;
  environment: string;
  event: string;
  message: string;
  requestId: string | null;
  userId: string | null;
  route: string | null;
  durationMs: number | null;
  meta: Record<string, unknown> | null;
}

export function resolveConfiguredLogLevel(
  raw = process.env.LOG_LEVEL
): AppLogLevel {
  const normalized = (raw ?? "").trim().toLowerCase();
  if (
    normalized === "debug" ||
    normalized === "info" ||
    normalized === "warn" ||
    normalized === "error"
  ) {
    return normalized;
  }
  return process.env.NODE_ENV === "production" ? "info" : "debug";
}

export function shouldEmitLog(
  level: AppLogLevel,
  minLevel = resolveConfiguredLogLevel()
): boolean {
  return LEVEL_WEIGHT[level] >= LEVEL_WEIGHT[minLevel];
}

function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[Truncated]";
  if (value === null || value === undefined) return value;

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack?.split("\n").slice(0, 6).join("\n"),
    };
  }

  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactValue(item, depth + 1));
  }

  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = redactValue(val, depth + 1);
      }
    }
    return out;
  }

  if (typeof value === "string" && value.length > 500) {
    return `${value.slice(0, 500)}…`;
  }

  return value;
}

/**
 * Recursively strips passwords, tokens, cookies, and raw payloads before log emission.
 */
export function redactSensitiveMeta(
  meta?: Record<string, unknown> | null,
  err?: unknown
): Record<string, unknown> | null {
  const combined: Record<string, unknown> = meta ? { ...meta } : {};
  if (err !== undefined) {
    combined.error = err;
  }
  if (Object.keys(combined).length === 0) return null;
  return redactValue(combined) as Record<string, unknown>;
}

export function buildStructuredLogPayload(
  input: LogEntryInput
): StructuredLogPayload {
  return {
    timestamp: new Date().toISOString(),
    level: input.level,
    service: "wandervault",
    environment:
      process.env.VERCEL_ENV || process.env.NODE_ENV || "development",
    event: input.event,
    message: input.message,
    requestId: input.requestId ?? null,
    userId: input.userId ?? null,
    route: input.route ?? null,
    durationMs:
      typeof input.durationMs === "number" && Number.isFinite(input.durationMs)
        ? Math.round(input.durationMs * 100) / 100
        : null,
    meta: redactSensitiveMeta(input.meta, input.error),
  };
}
