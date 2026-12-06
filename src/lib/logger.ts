import { persistAppLog } from "@/db/queries/logs";
import {
  buildStructuredLogPayload,
  shouldEmitLog,
  type LogEntryInput,
  type StructuredLogPayload,
} from "@/lib/log-format";
import type { AppLogLevel } from "@/types/geoorbit";

export type { LogEntryInput, StructuredLogPayload };

function emitToConsole(payload: StructuredLogPayload) {
  const serialized = JSON.stringify(payload);
  if (payload.level === "error") {
    console.error(serialized);
  } else if (payload.level === "warn") {
    console.warn(serialized);
  } else {
    console.log(serialized);
  }
}

async function shipToExternalSink(payload: StructuredLogPayload) {
  const webhookUrl = process.env.LOG_WEBHOOK_URL?.trim();
  if (!webhookUrl) return;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (process.env.LOG_WEBHOOK_BEARER_TOKEN) {
    headers.Authorization = `Bearer ${process.env.LOG_WEBHOOK_BEARER_TOKEN}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2000);
  try {
    await fetch(webhookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch {
    // External sink failures must never disrupt request handling.
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Emits a structured production log to stdout/stderr, an optional external log webhook,
 * and persists info/warn/error events into the centralized `app_logs` database store.
 */
export function logEvent(input: LogEntryInput): StructuredLogPayload | null {
  if (!shouldEmitLog(input.level)) {
    return null;
  }

  const payload = buildStructuredLogPayload(input);
  emitToConsole(payload);

  if (payload.level !== "debug") {
    void persistAppLog(payload).catch(() => {});
  }
  void shipToExternalSink(payload);

  return payload;
}

type LogContext = Omit<LogEntryInput, "level" | "event" | "message">;

function createLevelMethod(level: AppLogLevel) {
  return (event: string, message: string, context?: LogContext) =>
    logEvent({
      level,
      event,
      message,
      ...context,
    });
}

export const logger = {
  debug: createLevelMethod("debug"),
  info: createLevelMethod("info"),
  warn: createLevelMethod("warn"),
  error: createLevelMethod("error"),
};

export function extractRequestLogContext(request: Request) {
  const url = new URL(request.url);
  return {
    requestId:
      request.headers.get("x-request-id") || globalThis.crypto.randomUUID(),
    route: `${request.method} ${url.pathname}`,
  };
}
