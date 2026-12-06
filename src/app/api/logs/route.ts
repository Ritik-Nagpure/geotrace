import { NextResponse } from "next/server";
import { queryAppLogs } from "@/db/queries/logs";
import { getServerSessionUser } from "@/lib/auth";
import { extractRequestLogContext, logger } from "@/lib/logger";
import type { AppLogLevel } from "@/types/geoorbit";

const VALID_LEVELS = new Set(["all", "debug", "info", "warn", "error"]);

export async function GET(request: Request) {
  const reqCtx = extractRequestLogContext(request);
  const user = await getServerSessionUser();

  if (!user) {
    logger.warn("auth.logs.unauthorized", "Unauthenticated access attempt to /api/logs", reqCtx);
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (user.role !== "admin") {
    logger.warn("auth.logs.forbidden", "Non-admin user blocked from viewing system logs", {
      ...reqCtx,
      userId: user.id,
      meta: { role: user.role },
    });
    return NextResponse.json(
      { error: "Admin privileges required to inspect production logs." },
      { status: 403 }
    );
  }

  const url = new URL(request.url);
  const rawLevel = (url.searchParams.get("level") || "all").toLowerCase();
  const level = (VALID_LEVELS.has(rawLevel) ? rawLevel : "all") as
    | AppLogLevel
    | "all";
  const search = url.searchParams.get("search") || undefined;
  const rawLimit = Number.parseInt(url.searchParams.get("limit") || "100", 10);
  const limit = Number.isNaN(rawLimit) ? 100 : Math.min(200, Math.max(1, rawLimit));

  try {
    const logs = await queryAppLogs({ level, search, limit });
    return NextResponse.json({ logs });
  } catch (err) {
    logger.error("logs.query_failed", "Failed to query application logs", {
      ...reqCtx,
      userId: user.id,
      error: err,
    });
    return NextResponse.json(
      { error: "Failed to load application logs." },
      { status: 500 }
    );
  }
}
