"use server";

import { revalidatePath } from "next/cache";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { findOrCreateLocation } from "@/db/queries/locations";
import { createMediaRecord, deleteMediaRecord } from "@/db/queries/media";
import { upsertUserProfile } from "@/db/queries/users";
import { getServerSessionUser } from "@/lib/auth";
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

    const createdMedia = await createMediaRecord({
      userId: user.id,
      locationId: location.id,
      type: parsed.data.type,
      url: parsed.data.url,
      thumbnailUrl: parsed.data.thumbnailUrl ?? null,
      caption: parsed.data.caption ?? null,
    });

    revalidatePath("/");

    return {
      success: true as const,
      locationId: location.id,
      mediaId: createdMedia.id,
    };
  } catch (err) {
    console.error("Failed to create media pin:", err);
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
    return { success: true as const, locationId: deleted.locationId };
  } catch (err) {
    return {
      success: false as const,
      error:
        err instanceof Error ? err.message : "Failed to delete media item.",
    };
  }
}
