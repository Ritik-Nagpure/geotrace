"use server";

import { revalidatePath } from "next/cache";
import {
  deleteLocationById,
  getLocationByIdWithMedia,
  getLocationsWithMedia,
  updateLocationVisibility,
} from "@/db/queries/locations";
import type { PinVisibility } from "@/db/schema";
import { getServerSessionUser } from "@/lib/auth";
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
    return { success: true as const };
  } catch (err) {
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
    return { success: true as const, visibility: updated.visibility };
  } catch (err) {
    return {
      success: false as const,
      error:
        err instanceof Error ? err.message : "Failed to update visibility.",
    };
  }
}
