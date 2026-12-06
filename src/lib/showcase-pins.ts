import type { GeographyType } from "@/db/schema";
import type { LocationWithMediaDTO } from "@/types/geoorbit";

export const SHOWCASE_PIN_PREFIX = "showcase-";

interface ShowcaseSeed {
  slug: string;
  name: string;
  country: string;
  geographyType: GeographyType;
  latitude: number;
  longitude: number;
}

const SHOWCASE_POOL: ShowcaseSeed[] = [
  {
    slug: "zermatt",
    name: "Matterhorn Ridge",
    country: "Switzerland",
    geographyType: "mountain",
    latitude: 45.9766,
    longitude: 7.6585,
  },
  {
    slug: "fitz-roy",
    name: "Mount Fitz Roy",
    country: "Argentina",
    geographyType: "mountain",
    latitude: -49.2712,
    longitude: -73.0432,
  },
  {
    slug: "fuji",
    name: "Mount Fuji",
    country: "Japan",
    geographyType: "mountain",
    latitude: 35.3606,
    longitude: 138.7274,
  },
  {
    slug: "lofoten",
    name: "Lofoten Peaks",
    country: "Norway",
    geographyType: "mountain",
    latitude: 68.2086,
    longitude: 13.8825,
  },
  {
    slug: "reynisfjara",
    name: "Reynisfjara Coast",
    country: "Iceland",
    geographyType: "beach",
    latitude: 63.4042,
    longitude: -19.0449,
  },
  {
    slug: "whitehaven",
    name: "Whitehaven Beach",
    country: "Australia",
    geographyType: "beach",
    latitude: -20.2825,
    longitude: 149.0389,
  },
  {
    slug: "bora-bora",
    name: "Bora Bora Lagoon",
    country: "French Polynesia",
    geographyType: "beach",
    latitude: -16.5004,
    longitude: -151.7415,
  },
  {
    slug: "navagio",
    name: "Navagio Cove",
    country: "Greece",
    geographyType: "beach",
    latitude: 37.8594,
    longitude: 20.6249,
  },
  {
    slug: "waitomo",
    name: "Waitomo Caves",
    country: "New Zealand",
    geographyType: "cave",
    latitude: -38.2608,
    longitude: 175.1035,
  },
  {
    slug: "benagil",
    name: "Benagil Sea Cave",
    country: "Portugal",
    geographyType: "cave",
    latitude: 37.0872,
    longitude: -8.4237,
  },
  {
    slug: "son-doong",
    name: "Hang Son Doong",
    country: "Vietnam",
    geographyType: "cave",
    latitude: 17.4567,
    longitude: 106.2875,
  },
  {
    slug: "arashiyama",
    name: "Arashiyama Grove",
    country: "Japan",
    geographyType: "forest",
    latitude: 35.0094,
    longitude: 135.6668,
  },
  {
    slug: "redwood",
    name: "Redwood Canopy",
    country: "United States",
    geographyType: "forest",
    latitude: 41.2132,
    longitude: -124.0046,
  },
  {
    slug: "amazon",
    name: "Manaus Rainforest",
    country: "Brazil",
    geographyType: "forest",
    latitude: -3.119,
    longitude: -60.0217,
  },
  {
    slug: "wadi-rum",
    name: "Wadi Rum Valley",
    country: "Jordan",
    geographyType: "desert",
    latitude: 29.5765,
    longitude: 35.4194,
  },
  {
    slug: "sossusvlei",
    name: "Sossusvlei Dunes",
    country: "Namibia",
    geographyType: "desert",
    latitude: -24.7274,
    longitude: 15.3424,
  },
  {
    slug: "atacama",
    name: "Atacama Plateau",
    country: "Chile",
    geographyType: "desert",
    latitude: -23.8634,
    longitude: -69.1328,
  },
  {
    slug: "erg-chebbi",
    name: "Erg Chebbi Dunes",
    country: "Morocco",
    geographyType: "desert",
    latitude: 31.1492,
    longitude: -3.9721,
  },
  {
    slug: "berlin",
    name: "Berlin Mitte",
    country: "Germany",
    geographyType: "urban",
    latitude: 52.5163,
    longitude: 13.3777,
  },
  {
    slug: "jaipur",
    name: "Amber Fort Ridge",
    country: "India",
    geographyType: "urban",
    latitude: 26.9855,
    longitude: 75.8513,
  },
  {
    slug: "positano",
    name: "Positano Cliffs",
    country: "Italy",
    geographyType: "urban",
    latitude: 40.6281,
    longitude: 14.485,
  },
];

export function isShowcaseLocationId(locationId: string | null | undefined): boolean {
  return Boolean(locationId && locationId.startsWith(SHOWCASE_PIN_PREFIX));
}

/**
 * Returns a random subset of public globe pins across scattered coordinates
 * for unauthenticated visitors without exposing any user data.
 */
export function getRandomShowcasePins(count?: number): LocationWithMediaDTO[] {
  const targetCount =
    count !== undefined
      ? Math.max(1, Math.min(SHOWCASE_POOL.length, count))
      : 5 + Math.floor(Math.random() * 4); // 5 to 8 random pins

  const shuffled = [...SHOWCASE_POOL];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled.slice(0, targetCount).map((seed) => ({
    id: `${SHOWCASE_PIN_PREFIX}${seed.slug}`,
    userId: null,
    name: seed.name,
    country: seed.country,
    geographyType: seed.geographyType,
    visibility: "family",
    latitude: seed.latitude,
    longitude: seed.longitude,
    createdAt: "2026-01-01T00:00:00.000Z",
    mediaCount: 0,
    photoCount: 0,
    videoCount: 0,
    previewUrl: null,
    media: [],
    taggedMembers: [],
  }));
}
