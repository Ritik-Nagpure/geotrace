import type { PinVisibility } from "@/db/schema";
import type { AuthUserSummary } from "@/types/geoorbit";

export interface LocationAccessCheckInput {
  viewer: AuthUserSummary | null;
  locationUserId: string | null;
  visibility: PinVisibility;
  ownerFamilyId: string | null;
  taggedUserIds?: string[];
  mediaAuthorIds?: string[];
}

/**
 * Determines whether an authenticated viewer can see a database location pin.
 * Logged-in users see only their own pins or family-shared pins on which they are tagged.
 */
export function canViewerAccessLocation(
  params: LocationAccessCheckInput
): boolean {
  const {
    viewer,
    locationUserId,
    visibility,
    ownerFamilyId,
    taggedUserIds = [],
    mediaAuthorIds = [],
  } = params;

  if (!viewer) return false;

  const isOwner =
    locationUserId === viewer.id ||
    (locationUserId === null && mediaAuthorIds.includes(viewer.id));

  if (isOwner) {
    return true;
  }

  // Private pins remain strictly visible only to their creator.
  if (visibility === "private") {
    return false;
  }

  const sameFamily = Boolean(
    viewer.familyId && ownerFamilyId && viewer.familyId === ownerFamilyId
  );

  return sameFamily && taggedUserIds.includes(viewer.id);
}
