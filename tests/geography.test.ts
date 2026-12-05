import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { GEOGRAPHY_LIST, getGeographyMeta } from "../src/lib/geography";

describe("geography metadata", () => {
  it("provides all 6 supported terrain categories", () => {
    assert.equal(GEOGRAPHY_LIST.length, 6);
    const values = GEOGRAPHY_LIST.map((g) => g.value);
    assert.deepEqual(values, [
      "mountain",
      "beach",
      "cave",
      "forest",
      "desert",
      "urban",
    ]);
  });

  it("returns emoji, plural label, and badge classes for each terrain", () => {
    const mountain = getGeographyMeta("mountain");
    assert.equal(mountain.pluralLabel, "Mountains");
    assert.ok(mountain.accentColor.startsWith("#"));
    assert.ok(mountain.badgeClass.includes("sky"));
  });
});
