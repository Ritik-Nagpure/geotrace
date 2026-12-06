import { and, desc, eq, ilike, or } from "drizzle-orm";
import { db, isDatabaseConfigured } from "@/db";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { appLogs } from "@/db/schema";
import {
  e2eAppendAppLog,
  e2eQueryAppLogs,
  isE2EMockActive,
} from "@/lib/e2e-store";
import type { StructuredLogPayload } from "@/lib/log-format";
import type { AppLogDTO, AppLogLevel } from "@/types/geoorbit";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function persistAppLog(payload: StructuredLogPayload): Promise<void> {
  if (isE2EMockActive()) {
    e2eAppendAppLog({
      level: payload.level,
      event: payload.event,
      message: payload.message,
      requestId: payload.requestId,
      userId: payload.userId,
      route: payload.route,
      durationMs: payload.durationMs,
      meta: payload.meta,
      createdAt: payload.timestamp,
    });
    return;
  }

  if (!isDatabaseConfigured()) return;

  await ensureDatabaseSchema();
  const safeUserId =
    payload.userId && UUID_RE.test(payload.userId) ? payload.userId : null;

  await db.insert(appLogs).values({
    level: payload.level,
    event: payload.event,
    message: payload.message,
    requestId: payload.requestId,
    userId: safeUserId,
    route: payload.route,
    durationMs: payload.durationMs,
    metaJson: payload.meta ? JSON.stringify(payload.meta) : null,
  });
}

export async function queryAppLogs(params?: {
  level?: AppLogLevel | "all";
  search?: string;
  limit?: number;
}): Promise<AppLogDTO[]> {
  if (isE2EMockActive()) {
    return e2eQueryAppLogs(params);
  }

  if (!isDatabaseConfigured()) {
    return [];
  }

  await ensureDatabaseSchema();
  const limit = Math.min(200, Math.max(1, params?.limit ?? 100));
  const filters = [];

  if (params?.level && params.level !== "all") {
    filters.push(eq(appLogs.level, params.level));
  }

  const trimmedSearch = params?.search?.trim();
  if (trimmedSearch) {
    const pattern = `%${trimmedSearch}%`;
    filters.push(
      or(
        ilike(appLogs.event, pattern),
        ilike(appLogs.message, pattern),
        ilike(appLogs.route, pattern),
        ilike(appLogs.requestId, pattern)
      )
    );
  }

  const rows = await db
    .select()
    .from(appLogs)
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(appLogs.createdAt))
    .limit(limit);

  return rows.map((row) => {
    let parsedMeta: Record<string, unknown> | null = null;
    if (row.metaJson) {
      try {
        parsedMeta = JSON.parse(row.metaJson) as Record<string, unknown>;
      } catch {
        parsedMeta = { raw: row.metaJson };
      }
    }

    const level: AppLogLevel =
      row.level === "debug" ||
      row.level === "info" ||
      row.level === "warn" ||
      row.level === "error"
        ? row.level
        : "info";

    return {
      id: row.id,
      level,
      event: row.event,
      message: row.message,
      requestId: row.requestId,
      userId: row.userId,
      route: row.route,
      durationMs: row.durationMs,
      meta: parsedMeta,
      createdAt: row.createdAt.toISOString(),
    };
  });
}
