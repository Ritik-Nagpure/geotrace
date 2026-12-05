"use server";

import { revalidatePath } from "next/cache";
import { findOrCreateLocation } from "@/db/queries/locations";
import { createMediaRecord, deleteMediaRecord } from "@/db/queries/media";
import { upsertUserProfile } from "@/db/queries/users";
import { createSupabaseServerClient } from "@/lib/supabase/server";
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

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      success: false as const,
      error: "You must be signed in to pin media.",
    };
  }

  const resolvedEmail =
    user.email ||
    (user.user_metadata?.email as string | undefined) ||
    `${user.id}@users.noreply.wandervault.local`;

  try {
    await upsertUserProfile({
      id: user.id,
      email: resolvedEmail,
      username:
        (user.user_metadata?.username as string | undefined) ||
        (user.user_metadata?.user_name as string | undefined) ||
        (user.user_metadata?.full_name as string | undefined) ||
        resolvedEmail.split("@")[0],
      avatarUrl: (user.user_metadata?.avatar_url as string | undefined) ?? null,
    });

    const location = await findOrCreateLocation({
      locationId: parsed.data.locationId,
      name: parsed.data.name,
      country: parsed.data.country,
      geographyType: parsed.data.geographyType,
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
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false as const, error: "Unauthorized" };
  }

  const deleted = await deleteMediaRecord(mediaId, user.id);
  if (!deleted) {
    return { success: false as const, error: "Media item not found" };
  }

  revalidatePath("/");
  return { success: true as const };
}
