"use server";

import { revalidatePath } from "next/cache";
import {
  deleteLocationById,
  getLocationByIdWithMedia,
  getLocationsWithMedia,
  updateLocationPin,
  updateLocationVisibility,
} from "@/db/queries/locations";
import type { PinVisibility } from "@/db/schema";
import { getServerSessionUser } from "@/lib/auth";
import { logger } from "@/lib/logger";
import {
  updateLocationPinSchema,
  type UpdateLocationPinInput,
} from "@/lib/validations/media";
import type { GroupByMode } from "@/store/globeSlice";
import type { LocationWithMediaDTO } from "@/types/geoorbit";

export async function fetchGroupedLocationsAction(groupBy: GroupByMode) {
  const viewer = await getServerSessionUser();
  const allLocations = await getLocationsWithMedia(viewer);
  const grouped: Record<string, LocationWithMediaDTO[]> = {};

  for (const loc of allLocations) {
    const key = groupBy === "geography" ? loc.geographyType : loc.country;
    if (!grouped[key]) {
      grouped[key] = [];
    }
    grouped[key].push(loc);
  }

  return {
    groupBy,
    groups: grouped,
    locations: allLocations,
  };
}

export async function fetchLocationDetailsAction(locationId: string) {
  if (!locationId) return null;
  const viewer = await getServerSessionUser();
  return getLocationByIdWithMedia(locationId, viewer);
}

export async function deleteLocationPinAction(locationId: string) {
  const user = await getServerSessionUser();
  if (!user) {
    return { success: false as const, error: "Unauthorized" };
  }

  try {
    const deleted = await deleteLocationById({
      locationId,
      actorUserId: user.id,
      isAdmin: user.role === "admin",
    });

    if (!deleted) {
      return { success: false as const, error: "Pin not found." };
    }

    revalidatePath("/");
    revalidatePath(`/location/${locationId}`);
    logger.info("location.pin.deleted", "Deleted location pin", {
      userId: user.id,
      route: "action:deleteLocationPinAction",
      meta: { locationId },
    });
    return { success: true as const };
  } catch (err) {
    logger.warn("location.pin.delete_denied", "Delete location pin failed or denied", {
      userId: user.id,
      route: "action:deleteLocationPinAction",
      meta: { locationId },
      error: err,
    });
    return {
      success: false as const,
      error: err instanceof Error ? err.message : "Failed to delete pin.",
    };
  }
}

export async function updateLocationVisibilityAction(
  locationId: string,
  visibility: PinVisibility
) {
  const user = await getServerSessionUser();
  if (!user) {
    return { success: false as const, error: "Unauthorized" };
  }

  try {
    const updated = await updateLocationVisibility({
      locationId,
      actorUserId: user.id,
      isAdmin: user.role === "admin",
      visibility,
    });

    if (!updated) {
      return { success: false as const, error: "Pin not found." };
    }

    revalidatePath("/");
    revalidatePath(`/location/${locationId}`);
    logger.info("location.visibility.updated", "Updated pin visibility", {
      userId: user.id,
      route: "action:updateLocationVisibilityAction",
      meta: { locationId, visibility: updated.visibility },
    });
    return { success: true as const, visibility: updated.visibility };
  } catch (err) {
    logger.warn("location.visibility.failed", "Failed updating pin visibility", {
      userId: user.id,
      route: "action:updateLocationVisibilityAction",
      meta: { locationId, visibility },
      error: err,
    });
    return {
      success: false as const,
      error:
        err instanceof Error ? err.message : "Failed to update visibility.",
    };
  }
}

export async function updateLocationPinAction(
  rawInput: UpdateLocationPinInput
) {
  const parsed = updateLocationPinSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid pin details.",
    };
  }

  const user = await getServerSessionUser();
  if (!user) {
    return { success: false as const, error: "Unauthorized" };
  }

  try {
    const updated = await updateLocationPin({
      locationId: parsed.data.locationId,
      actorUserId: user.id,
      isAdmin: user.role === "admin",
      name: parsed.data.name,
      country: parsed.data.country,
      geographyType: parsed.data.geographyType,
      visibility: parsed.data.visibility,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      taggedUserIds: parsed.data.taggedUserIds,
    });

    if (!updated) {
      return { success: false as const, error: "Pin not found." };
    }

    revalidatePath("/");
    revalidatePath("/profile");
    revalidatePath("/upload");
    revalidatePath(`/location/${updated.id}`);
    logger.info("location.pin.updated", "Updated pin coordinates/metadata/tags", {
      userId: user.id,
      route: "action:updateLocationPinAction",
      meta: {
        locationId: updated.id,
        name: updated.name,
        country: updated.country,
        visibility: updated.visibility,
        taggedCount: updated.taggedMembers?.length ?? 0,
      },
    });
    return { success: true as const, location: updated };
  } catch (err) {
    logger.warn("location.pin.update_failed", "Pin update failed or denied", {
      userId: user.id,
      route: "action:updateLocationPinAction",
      meta: { locationId: parsed.data.locationId },
      error: err,
    });
    return {
      success: false as const,
      error: err instanceof Error ? err.message : "Failed to update pin.",
    };
  }
}
