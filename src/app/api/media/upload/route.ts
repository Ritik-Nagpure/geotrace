import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { getDatabaseUrl, isDatabaseConfigured } from "@/db";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { upsertUserProfile } from "@/db/queries/users";
import { getServerSessionUser } from "@/lib/auth";
import {
  inferMediaTypeFromMime,
  MAX_IMAGE_SIZE_BYTES,
} from "@/lib/storage";

const MAX_FALLBACK_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB fallback DB limit

export async function POST(request: Request) {
  try {
    const user = await getServerSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        { error: "Database is not configured (set NEON_DB or DATABASE_URL)." },
        { status: 500 }
      );
    }

    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No media file provided." },
        { status: 400 }
      );
    }

    const mediaType = inferMediaTypeFromMime(file.type);
    if (!mediaType) {
      return NextResponse.json(
        { error: "Unsupported format. Allowed: JPG, PNG, WebP, MP4, WebM." },
        { status: 400 }
      );
    }

    const maxBytes =
      mediaType === "photo" ? MAX_IMAGE_SIZE_BYTES : MAX_FALLBACK_VIDEO_BYTES;
    if (file.size > maxBytes) {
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

    return NextResponse.json({
      id: assetId,
      url: `/api/media/${assetId}`,
      mediaType,
    });
  } catch (err) {
    console.error("Fallback media upload error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to store media file.",
      },
      { status: 500 }
    );
  }
}
