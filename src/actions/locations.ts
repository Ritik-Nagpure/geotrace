"use server";

import {
  getLocationByIdWithMedia,
  getLocationsWithMedia,
} from "@/db/queries/locations";
import type { GroupByMode } from "@/store/globeSlice";
import type { LocationWithMediaDTO } from "@/types/geoorbit";

export async function fetchGroupedLocationsAction(groupBy: GroupByMode) {
  const allLocations = await getLocationsWithMedia();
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
  return getLocationByIdWithMedia(locationId);
}
