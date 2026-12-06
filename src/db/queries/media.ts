import { eq } from "drizzle-orm";
import { neon } from "@neondatabase/serverless";
import { db, getDatabaseUrl } from "@/db";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { media, type MediaType } from "@/db/schema";
import {
  e2eCreateMediaRecord,
  e2eDeleteMediaRecord,
  e2eUpdateMediaCaption,
  isE2EMockActive,
} from "@/lib/e2e-store";

const API_MEDIA_PREFIX = "/api/media/";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function cleanupStoredAssetByUrl(url: string | null | undefined) {
  if (!url || !url.startsWith(API_MEDIA_PREFIX)) return;
  const assetId = url.slice(API_MEDIA_PREFIX.length);
  if (!UUID_RE.test(assetId)) return;

  const dbUrl = getDatabaseUrl();
  if (!dbUrl) return;

  const sql = neon(dbUrl);
  await sql`DELETE FROM stored_assets WHERE id = ${assetId}`;
}

export async function createMediaRecord(input: {
  userId: string;
  locationId: string;
  type: MediaType;
  url: string;
  thumbnailUrl?: string | null;
  caption?: string | null;
}) {
  if (isE2EMockActive()) return e2eCreateMediaRecord(input);
  await ensureDatabaseSchema();
  const [created] = await db
    .insert(media)
    .values({
      userId: input.userId,
      locationId: input.locationId,
      type: input.type,
      url: input.url,
      thumbnailUrl: input.thumbnailUrl ?? null,
      caption: input.caption ?? null,
    })
    .returning();

  return created;
}

export async function deleteMediaRecord(params: {
  mediaId: string;
  actorUserId: string;
  isAdmin: boolean;
}) {
  if (isE2EMockActive()) return e2eDeleteMediaRecord(params);
  await ensureDatabaseSchema();

  const existing = await db.query.media.findFirst({
    where: eq(media.id, params.mediaId),
    with: {
      location: true,
    },
  });

  if (!existing) {
    return null;
  }

  const canDelete =
    existing.userId === params.actorUserId ||
    existing.location?.userId === params.actorUserId ||
    params.isAdmin;

  if (!canDelete) {
    throw new Error("You do not have permission to delete this media item.");
  }

  const [deleted] = await db
    .delete(media)
    .where(eq(media.id, params.mediaId))
    .returning();

  if (deleted) {
    await cleanupStoredAssetByUrl(deleted.url).catch(() => {});
  }

  return deleted ?? null;
}

export async function updateMediaCaptionRecord(params: {
  mediaId: string;
  actorUserId: string;
  isAdmin: boolean;
  caption: string | null;
}) {
  if (isE2EMockActive()) return e2eUpdateMediaCaption(params);
  await ensureDatabaseSchema();

  const existing = await db.query.media.findFirst({
    where: eq(media.id, params.mediaId),
    with: {
      location: true,
    },
  });

  if (!existing) {
    return null;
  }

  const canEdit =
    existing.userId === params.actorUserId ||
    existing.location?.userId === params.actorUserId ||
    params.isAdmin;

  if (!canEdit) {
    throw new Error("You do not have permission to edit this media item.");
  }

  const [updated] = await db
    .update(media)
    .set({ caption: params.caption })
    .where(eq(media.id, params.mediaId))
    .returning();

  return updated ?? null;
}
