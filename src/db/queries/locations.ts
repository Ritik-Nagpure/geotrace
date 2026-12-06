import { and, desc, eq, gte, inArray, lte } from "drizzle-orm";
import { db, isDatabaseConfigured } from "@/db";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import {
  locationTags,
  locations,
  media,
  users,
  type GeographyType,
  type PinVisibility,
} from "@/db/schema";
import { cleanupStoredAssetByUrl } from "@/db/queries/media";
import {
  e2eDeleteLocationById,
  e2eFindOrCreateLocation,
  e2eGetFeaturedMediaClusters,
  e2eGetLocationById,
  e2eGetLocationsWithMedia,
  e2eSyncLocationTags,
  e2eUpdateLocationPin,
  e2eUpdateLocationVisibility,
  isE2EMockActive,
} from "@/lib/e2e-store";
import { canViewerAccessLocation } from "@/lib/location-access";
import { logger } from "@/lib/logger";
import type {
  AuthUserSummary,
  FeaturedClusterCardDTO,
  LocationWithMediaDTO,
  MediaItemDTO,
  TaggedUserDTO,
} from "@/types/geoorbit";

const CLUSTER_ROTATIONS = [-7, 4, -3, 6, -5, 7, -4, 5, -6];
const CLUSTER_OFFSETS = [
  { x: -10, y: 6 },
  { x: 8, y: -4 },
  { x: 0, y: 0 },
];

type LocationWithRelations = NonNullable<
  Awaited<ReturnType<typeof queryLocationByIdRaw>>
>;

async function queryLocationByIdRaw(locationId: string) {
  return db.query.locations.findFirst({
    where: eq(locations.id, locationId),
    with: {
      owner: true,
      tags: {
        with: {
          user: true,
        },
      },
      media: {
        orderBy: [desc(media.createdAt)],
        with: {
          user: true,
        },
      },
    },
  });
}

function mapLocationRowToDTO(loc: LocationWithRelations): LocationWithMediaDTO {
  const mappedMedia: MediaItemDTO[] = loc.media.map((item) => ({
    id: item.id,
    userId: item.userId,
    locationId: item.locationId,
    type: item.type,
    url: item.url,
    thumbnailUrl: item.thumbnailUrl,
    caption: item.caption,
    createdAt: item.createdAt.toISOString(),
    authorName: item.user?.username,
  }));

  const photos = mappedMedia.filter((m) => m.type === "photo");
  const videos = mappedMedia.filter((m) => m.type === "video");
  const previewUrl =
    photos[0]?.thumbnailUrl || photos[0]?.url || videos[0]?.thumbnailUrl || null;

  const seenTagIds = new Set<string>();
  const taggedMembers: TaggedUserDTO[] = [];
  for (const tag of loc.tags ?? []) {
    if (!tag.user || seenTagIds.has(tag.user.id)) continue;
    seenTagIds.add(tag.user.id);
    taggedMembers.push({
      id: tag.user.id,
      username: tag.user.username,
      email: tag.user.email,
      avatarUrl: tag.user.avatarUrl,
    });
  }

  return {
    id: loc.id,
    userId: loc.userId ?? loc.media[0]?.userId ?? null,
    name: loc.name,
    country: loc.country,
    geographyType: loc.geographyType,
    visibility: loc.visibility,
    latitude: loc.latitude,
    longitude: loc.longitude,
    createdAt: loc.createdAt.toISOString(),
    mediaCount: mappedMedia.length,
    photoCount: photos.length,
    videoCount: videos.length,
    previewUrl,
    media: mappedMedia,
    taggedMembers,
  };
}

export async function getLocationsWithMedia(
  viewer: AuthUserSummary | null = null
): Promise<LocationWithMediaDTO[]> {
  if (isE2EMockActive()) return e2eGetLocationsWithMedia(viewer);
  if (!isDatabaseConfigured() || !viewer) {
    return [];
  }

  try {
    await ensureDatabaseSchema();

    const rows = await db.query.locations.findMany({
      orderBy: [desc(locations.createdAt)],
      with: {
        owner: true,
        tags: {
          with: {
            user: true,
          },
        },
        media: {
          orderBy: [desc(media.createdAt)],
          with: {
            user: true,
          },
        },
      },
    });

    return rows
      .filter((loc) =>
        canViewerAccessLocation({
          viewer,
          locationUserId: loc.userId ?? loc.media[0]?.userId ?? null,
          visibility: loc.visibility,
          ownerFamilyId: loc.owner?.familyId ?? loc.media[0]?.user?.familyId ?? null,
          taggedUserIds: (loc.tags ?? []).map((t) => t.userId),
          mediaAuthorIds: loc.media.map((m) => m.userId),
        })
      )
      .map(mapLocationRowToDTO);
  } catch (error) {
    logger.error("locations.query_failed", "Failed to fetch locations with media", {
      userId: viewer.id,
      error,
    });
    return [];
  }
}

export async function getLocationByIdWithMedia(
  locationId: string,
  viewer: AuthUserSummary | null = null
): Promise<LocationWithMediaDTO | null> {
  if (isE2EMockActive()) return e2eGetLocationById(locationId, viewer);
  if (!isDatabaseConfigured() || !viewer) {
    return null;
  }

  await ensureDatabaseSchema();

  const loc = await queryLocationByIdRaw(locationId);
  if (!loc) return null;

  if (
    !canViewerAccessLocation({
      viewer,
      locationUserId: loc.userId ?? loc.media[0]?.userId ?? null,
      visibility: loc.visibility,
      ownerFamilyId: loc.owner?.familyId ?? loc.media[0]?.user?.familyId ?? null,
      taggedUserIds: (loc.tags ?? []).map((t) => t.userId),
      mediaAuthorIds: loc.media.map((m) => m.userId),
    })
  ) {
    return null;
  }

  return mapLocationRowToDTO(loc);
}

export async function getFeaturedMediaClusters(
  viewer: AuthUserSummary | null = null
): Promise<FeaturedClusterCardDTO[][]> {
  if (isE2EMockActive()) return e2eGetFeaturedMediaClusters(viewer);
  if (!isDatabaseConfigured() || !viewer) {
    return [];
  }

  try {
    const visibleLocations = await getLocationsWithMedia(viewer);
    const cards: FeaturedClusterCardDTO[] = [];

    for (const loc of visibleLocations) {
      for (const item of loc.media) {
        if (item.type !== "photo") continue;
        const idx = cards.length;
        const offset = CLUSTER_OFFSETS[idx % CLUSTER_OFFSETS.length];
        cards.push({
          id: item.id,
          locationId: loc.id,
          locationName: loc.name,
          country: loc.country,
          geographyType: loc.geographyType,
          latitude: loc.latitude,
          longitude: loc.longitude,
          url: item.thumbnailUrl || item.url,
          caption: item.caption || `${loc.name}, ${loc.country}`,
          rotation: CLUSTER_ROTATIONS[idx % CLUSTER_ROTATIONS.length],
          offsetX: offset.x,
          offsetY: offset.y,
        });
        if (cards.length >= 9) break;
      }
      if (cards.length >= 9) break;
    }

    if (cards.length === 0) return [];

    const clusters: FeaturedClusterCardDTO[][] = [];
    for (let i = 0; i < cards.length; i += 3) {
      clusters.push(cards.slice(i, i + 3));
    }

    return clusters.slice(0, 3);
  } catch (error) {
    logger.error("locations.clusters_failed", "Failed to fetch featured media clusters", {
      userId: viewer.id,
      error,
    });
    return [];
  }
}

/**
 * Replaces the tagged family members for a location, restricting tags
 * strictly to members within the pin owner's family.
 */
export async function syncLocationTags(params: {
  locationId: string;
  ownerUserId: string;
  taggedUserIds: string[];
}) {
  if (isE2EMockActive()) {
    e2eSyncLocationTags(params);
    return;
  }
  await ensureDatabaseSchema();

  const owner = await db.query.users.findFirst({
    where: eq(users.id, params.ownerUserId),
  });

  await db
    .delete(locationTags)
    .where(eq(locationTags.locationId, params.locationId));

  const candidateIds = Array.from(
    new Set(params.taggedUserIds.filter((id) => id && id !== params.ownerUserId))
  );

  if (candidateIds.length === 0 || !owner?.familyId) {
    return;
  }

  const validFamilyUsers = await db.query.users.findMany({
    where: and(
      eq(users.familyId, owner.familyId),
      inArray(users.id, candidateIds)
    ),
  });

  if (validFamilyUsers.length === 0) {
    return;
  }

  await db
    .insert(locationTags)
    .values(
      validFamilyUsers.map((u) => ({
        locationId: params.locationId,
        userId: u.id,
      }))
    )
    .onConflictDoNothing();
}

export async function findOrCreateLocation(input: {
  locationId?: string | null;
  userId: string;
  name: string;
  country: string;
  geographyType: GeographyType;
  visibility: PinVisibility;
  latitude: number;
  longitude: number;
}) {
  if (isE2EMockActive()) return e2eFindOrCreateLocation(input);
  await ensureDatabaseSchema();

  if (input.locationId) {
    const existingById = await db.query.locations.findFirst({
      where: eq(locations.id, input.locationId),
    });
    if (existingById) {
      return existingById;
    }
  }

  const tolerance = 0.05;
  const nearby = await db.query.locations.findFirst({
    where: and(
      gte(locations.latitude, input.latitude - tolerance),
      lte(locations.latitude, input.latitude + tolerance),
      gte(locations.longitude, input.longitude - tolerance),
      lte(locations.longitude, input.longitude + tolerance),
      eq(locations.country, input.country),
      eq(locations.userId, input.userId)
    ),
  });

  if (nearby) {
    return nearby;
  }

  const [created] = await db
    .insert(locations)
    .values({
      userId: input.userId,
      name: input.name,
      country: input.country,
      geographyType: input.geographyType,
      visibility: input.visibility,
      latitude: input.latitude,
      longitude: input.longitude,
    })
    .returning();

  return created;
}

async function canActorManageExistingLocation(params: {
  actorUserId: string;
  isAdmin: boolean;
  existing: NonNullable<LocationWithRelations>;
}): Promise<boolean> {
  const { actorUserId, isAdmin, existing } = params;
  const ownsLocation =
    existing.userId === actorUserId ||
    (existing.userId === null &&
      existing.media.some((m) => m.userId === actorUserId));

  if (ownsLocation) return true;
  if (!isAdmin) return false;

  const ownerFamilyId =
    existing.owner?.familyId ?? existing.media[0]?.user?.familyId ?? null;
  if (!ownerFamilyId) {
    return existing.userId === null;
  }

  const actor = await db.query.users.findFirst({
    where: eq(users.id, actorUserId),
  });
  return Boolean(actor?.familyId && actor.familyId === ownerFamilyId);
}

export async function updateLocationPin(params: {
  locationId: string;
  actorUserId: string;
  isAdmin: boolean;
  name: string;
  country: string;
  geographyType: GeographyType;
  visibility: PinVisibility;
  latitude: number;
  longitude: number;
  taggedUserIds: string[];
}): Promise<LocationWithMediaDTO | null> {
  if (isE2EMockActive()) return e2eUpdateLocationPin(params);
  await ensureDatabaseSchema();

  const existing = await queryLocationByIdRaw(params.locationId);
  if (!existing) return null;

  const allowed = await canActorManageExistingLocation({
    actorUserId: params.actorUserId,
    isAdmin: params.isAdmin,
    existing,
  });

  if (!allowed) {
    throw new Error("Only the pin owner or family admin can edit this pin.");
  }

  const resolvedOwnerId = existing.userId ?? params.actorUserId;

  await db
    .update(locations)
    .set({
      userId: resolvedOwnerId,
      name: params.name.trim(),
      country: params.country.trim(),
      geographyType: params.geographyType,
      visibility: params.visibility,
      latitude: params.latitude,
      longitude: params.longitude,
    })
    .where(eq(locations.id, params.locationId));

  await syncLocationTags({
    locationId: params.locationId,
    ownerUserId: resolvedOwnerId,
    taggedUserIds: params.taggedUserIds,
  });

  const refreshed = await queryLocationByIdRaw(params.locationId);
  return refreshed ? mapLocationRowToDTO(refreshed) : null;
}

export async function deleteLocationById(params: {
  locationId: string;
  actorUserId: string;
  isAdmin: boolean;
}) {
  if (isE2EMockActive()) return e2eDeleteLocationById(params);
  await ensureDatabaseSchema();

  const existing = await queryLocationByIdRaw(params.locationId);
  if (!existing) return null;

  const allowed = await canActorManageExistingLocation({
    actorUserId: params.actorUserId,
    isAdmin: params.isAdmin,
    existing,
  });

  if (!allowed) {
    throw new Error("You do not have permission to delete this pin.");
  }

  const [deleted] = await db
    .delete(locations)
    .where(eq(locations.id, params.locationId))
    .returning();

  if (deleted) {
    await Promise.all(
      existing.media.map((m) => cleanupStoredAssetByUrl(m.url).catch(() => {}))
    );
  }

  return deleted ?? null;
}

export async function updateLocationVisibility(params: {
  locationId: string;
  actorUserId: string;
  isAdmin: boolean;
  visibility: PinVisibility;
}) {
  if (isE2EMockActive()) return e2eUpdateLocationVisibility(params);
  await ensureDatabaseSchema();

  const existing = await queryLocationByIdRaw(params.locationId);
  if (!existing) return null;

  const allowed = await canActorManageExistingLocation({
    actorUserId: params.actorUserId,
    isAdmin: params.isAdmin,
    existing,
  });

  if (!allowed) {
    throw new Error("Only the pin owner or admin can change visibility.");
  }

  const [updated] = await db
    .update(locations)
    .set({
      visibility: params.visibility,
      userId: existing.userId ?? params.actorUserId,
    })
    .where(eq(locations.id, params.locationId))
    .returning();

  return updated ?? null;
}

export async function getAllUsersCount(): Promise<number> {
  if (!isDatabaseConfigured()) return 0;
  const rows = await db.select({ id: users.id }).from(users);
  return rows.length;
}
