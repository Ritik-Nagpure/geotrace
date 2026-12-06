import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { getDatabaseUrl, isDatabaseConfigured } from "@/db";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { upsertUserProfile } from "@/db/queries/users";
import { getServerSessionUser } from "@/lib/auth";
import { e2eStoreAsset, isE2EMockActive } from "@/lib/e2e-store";
import { extractRequestLogContext, logger } from "@/lib/logger";
import {
  inferMediaTypeFromMime,
  MAX_IMAGE_SIZE_BYTES,
} from "@/lib/storage";

const MAX_FALLBACK_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB fallback DB limit

export async function POST(request: Request) {
  const startMs = Date.now();
  const reqCtx = extractRequestLogContext(request);
  try {
    const user = await getServerSessionUser();
    if (!user) {
      logger.warn("media.upload.unauthorized", "Unauthenticated media upload rejected", reqCtx);
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isDatabaseConfigured() && !isE2EMockActive()) {
      logger.error("media.upload.db_missing", "Media upload rejected because database is not configured", {
        ...reqCtx,
        userId: user.id,
      });
      return NextResponse.json(
        { error: "Database is not configured (set NEON_DB or DATABASE_URL)." },
        { status: 500 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      logger.warn("media.upload.rejected", "Upload missing file payload", {
        ...reqCtx,
        userId: user.id,
      });
      return NextResponse.json(
        { error: "No media file provided." },
        { status: 400 }
      );
    }

    const mediaType = inferMediaTypeFromMime(file.type);
    if (!mediaType) {
      logger.warn("media.upload.rejected", "Rejected unsupported media MIME type", {
        ...reqCtx,
        userId: user.id,
        meta: { mimeType: file.type, fileName: file.name },
      });
      return NextResponse.json(
        { error: "Unsupported format. Allowed: JPG, PNG, WebP, MP4, WebM." },
        { status: 400 }
      );
    }

    const maxBytes =
      mediaType === "photo" ? MAX_IMAGE_SIZE_BYTES : MAX_FALLBACK_VIDEO_BYTES;
    if (file.size > maxBytes) {
      logger.warn("media.upload.rejected", "Rejected oversized media upload", {
        ...reqCtx,
        userId: user.id,
        meta: { mediaType, fileSize: file.size, maxBytes },
      });
      return NextResponse.json(
        {
          error:
            mediaType === "photo"
              ? "Images must be under 15 MB."
              : "Fallback video upload must be under 25 MB.",
        },
        { status: 400 }
      );
    }

    if (isE2EMockActive()) {
      const arrayBuffer = await file.arrayBuffer();
      const base64 = Buffer.from(arrayBuffer).toString("base64");
      const assetId = e2eStoreAsset({
        userId: user.id,
        mimeType: file.type,
        dataBase64: base64,
      });
      logger.info("media.upload.stored", "Stored uploaded media asset (E2E store)", {
        ...reqCtx,
        userId: user.id,
        durationMs: Date.now() - startMs,
        meta: { assetId, mediaType, fileSize: file.size },
      });
      return NextResponse.json({
        id: assetId,
        url: `/api/media/${assetId}`,
        mediaType,
      });
    }

    await ensureDatabaseSchema();
    await upsertUserProfile(user);

    const arrayBuffer = await file.arrayBuffer();
    const base64 = Buffer.from(arrayBuffer).toString("base64");
    const assetId = randomUUID();

    const sql = neon(getDatabaseUrl()!);
    await sql`
      INSERT INTO stored_assets (id, user_id, mime_type, data_base64)
      VALUES (${assetId}, ${user.id}, ${file.type}, ${base64})
    `;

    logger.info("media.upload.stored", "Stored uploaded media asset in database", {
      ...reqCtx,
      userId: user.id,
      durationMs: Date.now() - startMs,
      meta: { assetId, mediaType, fileSize: file.size },
    });

    return NextResponse.json({
      id: assetId,
      url: `/api/media/${assetId}`,
      mediaType,
    });
  } catch (err) {
    logger.error("media.upload.failed", "Media upload failed", {
      ...reqCtx,
      durationMs: Date.now() - startMs,
      error: err,
    });
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to store media file.",
      },
      { status: 500 }
    );
  }
}
