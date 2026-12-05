import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { media, type MediaType } from "@/db/schema";

export async function createMediaRecord(input: {
  userId: string;
  locationId: string;
  type: MediaType;
  url: string;
  thumbnailUrl?: string | null;
  caption?: string | null;
}) {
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

export async function deleteMediaRecord(mediaId: string, userId: string) {
  const [deleted] = await db
    .delete(media)
    .where(and(eq(media.id, mediaId), eq(media.userId, userId)))
    .returning();

  return deleted ?? null;
}
