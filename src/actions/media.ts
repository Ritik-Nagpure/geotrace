"use server";

import { revalidatePath } from "next/cache";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { findOrCreateLocation, syncLocationTags } from "@/db/queries/locations";
import {
  createMediaRecord,
  deleteMediaRecord,
  updateMediaCaptionRecord,
} from "@/db/queries/media";
import { upsertUserProfile } from "@/db/queries/users";
import { getServerSessionUser } from "@/lib/auth";
import { logger } from "@/lib/logger";
import {
  createMediaPinSchema,
  type CreateMediaPinInput,
} from "@/lib/validations/media";

export async function createMediaPinAction(rawInput: CreateMediaPinInput) {
  const parsed = createMediaPinSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid upload payload.",
    };
  }

  const user = await getServerSessionUser();
  if (!user) {
    return {
      success: false as const,
      error: "You must be signed in to pin media.",
    };
  }

  try {
    await ensureDatabaseSchema();

    await upsertUserProfile({
      id: user.id,
      email: user.email,
      username: user.username,
      avatarUrl: user.avatarUrl,
    });

    const location = await findOrCreateLocation({
      locationId: parsed.data.locationId,
      userId: user.id,
      name: parsed.data.name,
      country: parsed.data.country,
      geographyType: parsed.data.geographyType,
      visibility: parsed.data.visibility,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
    });

    const canSyncTags =
      location.userId === user.id || user.role === "admin" || !location.userId;
    if (canSyncTags && parsed.data.taggedUserIds.length > 0) {
      await syncLocationTags({
        locationId: location.id,
        ownerUserId: location.userId ?? user.id,
        taggedUserIds: parsed.data.taggedUserIds,
      });
    }

    const createdMedia = await createMediaRecord({
      userId: user.id,
      locationId: location.id,
      type: parsed.data.type,
      url: parsed.data.url,
      thumbnailUrl: parsed.data.thumbnailUrl ?? null,
      caption: parsed.data.caption ?? null,
    });

    revalidatePath("/");
    revalidatePath("/profile");

    logger.info("media.pin.created", "Created media pin item", {
      userId: user.id,
      route: "action:createMediaPinAction",
      meta: {
        locationId: location.id,
        mediaId: createdMedia.id,
        mediaType: parsed.data.type,
        visibility: parsed.data.visibility,
        taggedCount: parsed.data.taggedUserIds.length,
      },
    });

    return {
      success: true as const,
      locationId: location.id,
      mediaId: createdMedia.id,
    };
  } catch (err) {
    logger.error("media.pin.create_failed", "Failed to create media pin", {
      userId: user.id,
      route: "action:createMediaPinAction",
      error: err,
    });
    return {
      success: false as const,
      error:
        err instanceof Error
          ? err.message
          : "Database error while saving media pin.",
    };
  }
}

export async function deleteMediaPinAction(mediaId: string) {
  const user = await getServerSessionUser();
  if (!user) {
    return { success: false as const, error: "Unauthorized" };
  }

  try {
    await ensureDatabaseSchema();
    const deleted = await deleteMediaRecord({
      mediaId,
      actorUserId: user.id,
      isAdmin: user.role === "admin",
    });

    if (!deleted) {
      return { success: false as const, error: "Media item not found" };
    }

    revalidatePath("/");
    revalidatePath(`/location/${deleted.locationId}`);
    logger.info("media.pin.deleted", "Deleted media item", {
      userId: user.id,
      route: "action:deleteMediaPinAction",
      meta: { mediaId, locationId: deleted.locationId },
    });
    return { success: true as const, locationId: deleted.locationId };
  } catch (err) {
    logger.warn("media.pin.delete_denied", "Delete media item blocked or failed", {
      userId: user.id,
      route: "action:deleteMediaPinAction",
      meta: { mediaId },
      error: err,
    });
    return {
      success: false as const,
      error:
        err instanceof Error ? err.message : "Failed to delete media item.",
    };
  }
}

export async function updateMediaCaptionAction(input: {
  mediaId: string;
  caption: string;
}) {
  const user = await getServerSessionUser();
  if (!user) {
    return { success: false as const, error: "Unauthorized" };
  }

  const trimmed = input.caption.trim();
  if (trimmed.length > 240) {
    return {
      success: false as const,
      error: "Caption cannot exceed 240 characters.",
    };
  }

  try {
    await ensureDatabaseSchema();
    const updated = await updateMediaCaptionRecord({
      mediaId: input.mediaId,
      actorUserId: user.id,
      isAdmin: user.role === "admin",
      caption: trimmed || null,
    });

    if (!updated) {
      return { success: false as const, error: "Media item not found" };
    }

    revalidatePath("/");
    revalidatePath(`/location/${updated.locationId}`);
    logger.info("media.pin.caption_updated", "Updated media caption", {
      userId: user.id,
      route: "action:updateMediaCaptionAction",
      meta: { mediaId: input.mediaId, locationId: updated.locationId },
    });

    return {
      success: true as const,
      caption: updated.caption,
      locationId: updated.locationId,
    };
  } catch (err) {
    logger.warn("media.pin.caption_denied", "Failed to update media caption", {
      userId: user.id,
      route: "action:updateMediaCaptionAction",
      meta: { mediaId: input.mediaId },
      error: err,
    });
    return {
      success: false as const,
      error:
        err instanceof Error ? err.message : "Failed to update media caption.",
    };
  }
}
