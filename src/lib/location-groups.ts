import { GEOGRAPHY_LIST } from "./geography";
import type { GroupByMode } from "../store/globeSlice";
import type { LocationWithMediaDTO } from "../types/geoorbit";

export interface LocationGroup {
  key: string;
  label: string;
  emoji: string;
  items: LocationWithMediaDTO[];
  totalMedia: number;
}

export type VirtualLocationRow =
  | {
      kind: "header";
      id: string;
      groupKey: string;
      label: string;
      emoji: string;
      count: number;
      isOpen: boolean;
    }
  | {
      kind: "location";
      id: string;
      groupKey: string;
      location: LocationWithMediaDTO;
    };

export function groupLocations(
  locations: LocationWithMediaDTO[],
  groupByMode: GroupByMode
): LocationGroup[] {
  if (groupByMode === "geography") {
    return GEOGRAPHY_LIST.map((geo) => {
      const items = locations.filter((loc) => loc.geographyType === geo.value);
      const totalMedia = items.reduce((acc, loc) => acc + loc.mediaCount, 0);
      return {
        key: geo.value,
        label: geo.pluralLabel,
        emoji: geo.emoji,
        items,
        totalMedia,
      };
    }).filter((group) => group.items.length > 0);
  }

  const byCountry = new Map<string, LocationWithMediaDTO[]>();
  for (const loc of locations) {
    const existing = byCountry.get(loc.country) ?? [];
    existing.push(loc);
    byCountry.set(loc.country, existing);
  }

  return Array.from(byCountry.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([country, items]) => ({
      key: country,
      label: country,
      emoji: "🌍",
      items,
      totalMedia: items.reduce((acc, loc) => acc + loc.mediaCount, 0),
    }));
}

export function flattenLocationRows(
  groups: LocationGroup[],
  expandedGroups: Record<string, boolean>,
  activeGroupKey: string | null
): VirtualLocationRow[] {
  const rows: VirtualLocationRow[] = [];

  for (const group of groups) {
    const isOpen = expandedGroups[group.key] ?? group.key === activeGroupKey;
    rows.push({
      kind: "header",
      id: `header-${group.key}`,
      groupKey: group.key,
      label: group.label,
      emoji: group.emoji,
      count: group.items.length,
      isOpen,
    });

    if (isOpen) {
      for (const location of group.items) {
        rows.push({
          kind: "location",
          id: `loc-${group.key}-${location.id}`,
          groupKey: group.key,
          location,
        });
      }
    }
  }

  return rows;
}
