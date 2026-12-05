import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db, isDatabaseConfigured } from "@/db";
import { locations, media, users, type GeographyType } from "@/db/schema";
import type {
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

export async function getLocationsWithMedia(): Promise<LocationWithMediaDTO[]> {
  if (!isDatabaseConfigured()) {
    return [];
  }

  try {
    const rows = await db.query.locations.findMany({
      orderBy: [desc(locations.createdAt)],
      with: {
        media: {
          orderBy: [desc(media.createdAt)],
          with: {
            user: true,
          },
        },
      },
    });

    return rows.map((loc) => {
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

      return {
        id: loc.id,
        name: loc.name,
        country: loc.country,
        geographyType: loc.geographyType,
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
  locationId: string
): Promise<LocationWithMediaDTO | null> {
  if (!isDatabaseConfigured()) {
    return null;
  }

  const loc = await db.query.locations.findFirst({
    where: eq(locations.id, locationId),
    with: {
      media: {
        orderBy: [desc(media.createdAt)],
        with: {
          user: true,
        },
      },
    },
  });

  if (!loc) return null;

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
    name: loc.name,
    country: loc.country,
    geographyType: loc.geographyType,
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

export async function getFeaturedMediaClusters(): Promise<
  FeaturedClusterCardDTO[][]
> {
  if (!isDatabaseConfigured()) {
    return [];
  }

  try {
    const recentPhotos = await db
      .select({
        id: media.id,
        url: media.url,
        thumbnailUrl: media.thumbnailUrl,
        caption: media.caption,
        locationId: locations.id,
        locationName: locations.name,
        country: locations.country,
        geographyType: locations.geographyType,
        latitude: locations.latitude,
        longitude: locations.longitude,
      })
      .from(media)
      .innerJoin(locations, eq(media.locationId, locations.id))
      .where(eq(media.type, "photo"))
      .orderBy(desc(media.createdAt))
      .limit(9);

    if (recentPhotos.length === 0) {
      return [];
    }

    const cards: FeaturedClusterCardDTO[] = recentPhotos.map((row, index) => {
      const offset = CLUSTER_OFFSETS[index % CLUSTER_OFFSETS.length];
      return {
        id: row.id,
        locationId: row.locationId,
        locationName: row.locationName,
        country: row.country,
        geographyType: row.geographyType,
        latitude: row.latitude,
        longitude: row.longitude,
        url: row.thumbnailUrl || row.url,
        caption: row.caption || `${row.locationName}, ${row.country}`,
        rotation: CLUSTER_ROTATIONS[index % CLUSTER_ROTATIONS.length],
        offsetX: offset.x,
        offsetY: offset.y,
      };
    });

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
  name: string;
  country: string;
  geographyType: GeographyType;
  latitude: number;
  longitude: number;
}) {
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
      eq(locations.country, input.country)
    ),
  });

  if (nearby) {
    return nearby;
  }

  const [created] = await db
    .insert(locations)
    .values({
      name: input.name,
      country: input.country,
      geographyType: input.geographyType,
      latitude: input.latitude,
      longitude: input.longitude,
    })
    .returning();

  return created;
}

export async function getAllUsersCount(): Promise<number> {
  if (!isDatabaseConfigured()) return 0;
  const rows = await db.select({ id: users.id }).from(users);
  return rows.length;
}
