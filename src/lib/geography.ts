import type { GeographyType } from "@/db/schema";

export interface GeographyMeta {
  value: GeographyType;
  label: string;
  pluralLabel: string;
  emoji: string;
  accentColor: string;
  badgeClass: string;
}

export const GEOGRAPHY_META: Record<GeographyType, GeographyMeta> = {
  mountain: {
    value: "mountain",
    label: "Mountain",
    pluralLabel: "Mountains",
    emoji: "🏔️",
    accentColor: "#38bdf8",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-400/30",
  },
  beach: {
    value: "beach",
    label: "Beach",
    pluralLabel: "Beaches",
    emoji: "🏖️",
    accentColor: "#2dd4bf",
    badgeClass: "bg-teal-500/15 text-teal-300 border-teal-400/30",
  },
  cave: {
    value: "cave",
    label: "Cave",
    pluralLabel: "Caves",
    emoji: "🦇",
    accentColor: "#a78bfa",
    badgeClass: "bg-violet-500/15 text-violet-300 border-violet-400/30",
  },
  forest: {
    value: "forest",
    label: "Forest",
    pluralLabel: "Forests",
    emoji: "🌲",
    accentColor: "#34d399",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/30",
  },
  desert: {
    value: "desert",
    label: "Desert",
    pluralLabel: "Deserts",
    emoji: "🏜️",
    accentColor: "#fbbf24",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-400/30",
  },
  urban: {
    value: "urban",
    label: "Urban",
    pluralLabel: "Urban Cities",
    emoji: "🌆",
    accentColor: "#f472b6",
    badgeClass: "bg-pink-500/15 text-pink-300 border-pink-400/30",
  },
};

export const GEOGRAPHY_LIST: GeographyMeta[] = Object.values(GEOGRAPHY_META);

export function getGeographyMeta(type: GeographyType): GeographyMeta {
  return GEOGRAPHY_META[type];
}
