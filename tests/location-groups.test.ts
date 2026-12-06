import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  flattenLocationRows,
  groupLocations,
} from "../src/lib/location-groups";
import type { LocationWithMediaDTO } from "../src/types/geoorbit";

const MOCK_LOCATIONS: LocationWithMediaDTO[] = [
  {
    id: "loc-1",
    userId: "user-1",
    name: "Mount Fitz Roy",
    country: "Argentina",
    geographyType: "mountain",
    visibility: "family",
    latitude: -49.27,
    longitude: -73.04,
    createdAt: "2026-01-01T00:00:00.000Z",
    mediaCount: 4,
    photoCount: 3,
    videoCount: 1,
    previewUrl: null,
    media: [],
  },
  {
    id: "loc-2",
    userId: "user-1",
    name: "Swiss Alps",
    country: "Switzerland",
    geographyType: "mountain",
    visibility: "private",
    latitude: 45.97,
    longitude: 7.65,
    createdAt: "2026-01-02T00:00:00.000Z",
    mediaCount: 2,
    photoCount: 2,
    videoCount: 0,
    previewUrl: null,
    media: [],
  },
  {
    id: "loc-3",
    userId: "user-2",
    name: "Reynisfjara Beach",
    country: "Iceland",
    geographyType: "beach",
    visibility: "family",
    latitude: 63.4,
    longitude: -19.04,
    createdAt: "2026-01-03T00:00:00.000Z",
    mediaCount: 1,
    photoCount: 1,
    videoCount: 0,
    previewUrl: null,
    media: [],
  },
];

describe("location-groups virtualization helpers", () => {
  it("groups locations by geography and sums media counts", () => {
    const groups = groupLocations(MOCK_LOCATIONS, "geography");
    assert.equal(groups.length, 2);
    assert.equal(groups[0].key, "mountain");
    assert.equal(groups[0].items.length, 2);
    assert.equal(groups[0].totalMedia, 6);
    assert.equal(groups[1].key, "beach");
  });

  it("groups locations alphabetically by country", () => {
    const groups = groupLocations(MOCK_LOCATIONS, "country");
    assert.deepEqual(
      groups.map((g) => g.key),
      ["Argentina", "Iceland", "Switzerland"]
    );
  });

  it("flattens headers and expanded location rows for TanStack Virtual", () => {
    const groups = groupLocations(MOCK_LOCATIONS, "geography");
    const rows = flattenLocationRows(groups, { beach: true }, "mountain");

    assert.deepEqual(
      rows.map((r) => r.id),
      [
        "header-mountain",
        "loc-mountain-loc-1",
        "loc-mountain-loc-2",
        "header-beach",
        "loc-beach-loc-3",
      ]
    );
  });

  it("collapses groups when explicitly toggled closed", () => {
    const groups = groupLocations(MOCK_LOCATIONS, "geography");
    const rows = flattenLocationRows(groups, { mountain: false }, "mountain");
    assert.deepEqual(
      rows.map((r) => r.id),
      ["header-mountain", "header-beach"]
    );
  });
});
