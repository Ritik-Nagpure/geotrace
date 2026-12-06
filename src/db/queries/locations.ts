import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db, isDatabaseConfigured } from "@/db";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import {
  locations,
  media,
  users,
  type GeographyType,
  type PinVisibility,
} from "@/db/schema";
import { cleanupStoredAssetByUrl } from "@/db/queries/media";
import type {
  AuthUserSummary,
  FeaturedClusterCardDTO,
  LocationWithMediaDTO,
  MediaItemDTO,
} from "@/types/geoorbit";

const CLUSTER_ROTATIONS = [-7, 4, -3, 6, -5, 7, -4, 5, -6];
const CLUSTER_OFFSETS = [
  { x: -10, y: 6 },
  { x: 8, y: -4 },
  { x: 0, y: 0 },
];

function canViewerAccessLocation(params: {
  viewer: AuthUserSummary | null;
  locationUserId: string | null;
  visibility: PinVisibility;
  ownerFamilyId: string | null;
}): boolean {
  const { viewer, locationUserId, visibility, ownerFamilyId } = params;
  if (!viewer) return false;

  // Private pins are strictly visible only to their creator
  if (visibility === "private") {
    return locationUserId === viewer.id;
  }

  // Family pins are visible to the creator and members sharing the same familyId
  if (locationUserId === viewer.id) return true;
  if (viewer.familyId && ownerFamilyId && viewer.familyId === ownerFamilyId) {
    return true;
  }
  return false;
}

export async function getLocationsWithMedia(
  viewer: AuthUserSummary | null = null
): Promise<LocationWithMediaDTO[]> {
  if (!isDatabaseConfigured() || !viewer) {
    return [];
  }

  try {
    await ensureDatabaseSchema();

    const rows = await db.query.locations.findMany({
      orderBy: [desc(locations.createdAt)],
      with: {
        owner: true,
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
        })
      )
      .map((loc) => {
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
          photos[0]?.thumbnailUrl ||
          photos[0]?.url ||
          videos[0]?.thumbnailUrl ||
          null;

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
        };
      });
  } catch (error) {
    console.error("Failed to fetch locations with media:", error);
    return [];
  }
}

export async function getLocationByIdWithMedia(
  locationId: string,
  viewer: AuthUserSummary | null = null
): Promise<LocationWithMediaDTO | null> {
  if (!isDatabaseConfigured()) {
    return null;
  }

  await ensureDatabaseSchema();

  const loc = await db.query.locations.findFirst({
    where: eq(locations.id, locationId),
    with: {
      owner: true,
      media: {
        orderBy: [desc(media.createdAt)],
        with: {
          user: true,
        },
      },
    },
  });

  if (!loc) return null;

  if (
    viewer &&
    !canViewerAccessLocation({
      viewer,
      locationUserId: loc.userId ?? loc.media[0]?.userId ?? null,
      visibility: loc.visibility,
      ownerFamilyId: loc.owner?.familyId ?? loc.media[0]?.user?.familyId ?? null,
    })
  ) {
    return null;
  }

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
    previewUrl:
      photos[0]?.thumbnailUrl || photos[0]?.url || videos[0]?.thumbnailUrl || null,
    media: mappedMedia,
  };
}

export async function getFeaturedMediaClusters(
  viewer: AuthUserSummary | null = null
): Promise<FeaturedClusterCardDTO[][]> {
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
    console.error("Failed to fetch featured media clusters:", error);
    return [];
  }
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

export async function deleteLocationById(params: {
  locationId: string;
  actorUserId: string;
  isAdmin: boolean;
}) {
  await ensureDatabaseSchema();

  const existing = await db.query.locations.findFirst({
    where: eq(locations.id, params.locationId),
    with: {
      media: true,
    },
  });

  if (!existing) return null;

  const ownsLocation =
    existing.userId === params.actorUserId ||
    (existing.userId === null &&
      existing.media.some((m) => m.userId === params.actorUserId));

  if (!ownsLocation && !params.isAdmin) {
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
  await ensureDatabaseSchema();

  const existing = await db.query.locations.findFirst({
    where: eq(locations.id, params.locationId),
    with: {
      media: true,
    },
  });

  if (!existing) return null;

  const ownsLocation =
    existing.userId === params.actorUserId ||
    (existing.userId === null &&
      existing.media.some((m) => m.userId === params.actorUserId));

  if (!ownsLocation && !params.isAdmin) {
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
