import type { GeographyType } from "@/db/schema";

export interface GeographyMeta {
  value: GeographyType;
  label: string;
  pluralLabel: string;
  emoji: string;
  accentColor: string;
  strokeColor: string;
  badgeClass: string;
}

export const GEOGRAPHY_META: Record<GeographyType, GeographyMeta> = {
  mountain: {
    value: "mountain",
    label: "Mountain",
    pluralLabel: "Mountains",
    emoji: "🏔️",
    accentColor: "#f8fafc", // Snow white
    strokeColor: "#1e293b",
    badgeClass: "bg-slate-100/20 text-slate-100 border-slate-200/40",
  },
  beach: {
    value: "beach",
    label: "Beach",
    pluralLabel: "Beaches",
    emoji: "🏖️",
    accentColor: "#1d4ed8", // Dark blue
    strokeColor: "#f8fafc",
    badgeClass: "bg-blue-700/25 text-blue-300 border-blue-500/45",
  },
  cave: {
    value: "cave",
    label: "Cave",
    pluralLabel: "Caves",
    emoji: "🦇",
    accentColor: "#7c3aed", // Deep cave violet
    strokeColor: "#f8fafc",
    badgeClass: "bg-violet-600/20 text-violet-300 border-violet-400/35",
  },
  forest: {
    value: "forest",
    label: "Forest",
    pluralLabel: "Forests",
    emoji: "🌲",
    accentColor: "#16a34a", // Forest green
    strokeColor: "#f8fafc",
    badgeClass: "bg-green-600/20 text-green-300 border-green-500/40",
  },
  desert: {
    value: "desert",
    label: "Desert",
    pluralLabel: "Deserts",
    emoji: "🏜️",
    accentColor: "#facc15", // Sand yellow
    strokeColor: "#422006",
    badgeClass: "bg-yellow-500/20 text-yellow-200 border-yellow-400/40",
  },
  urban: {
    value: "urban",
    label: "Urban",
    pluralLabel: "Urban Cities",
    emoji: "🌆",
    accentColor: "#ef4444", // Urban crimson red
    strokeColor: "#f8fafc",
    badgeClass: "bg-rose-500/20 text-rose-300 border-rose-400/40",
  },
};

export const GEOGRAPHY_LIST: GeographyMeta[] = Object.values(GEOGRAPHY_META);

export function getGeographyMeta(type: GeographyType): GeographyMeta {
  return GEOGRAPHY_META[type];
}
