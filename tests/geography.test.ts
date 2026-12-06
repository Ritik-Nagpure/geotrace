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

  it("maps beach=dark blue, mountain=snow, forest=green, desert=yellow, and contrast strokes", () => {
    const mountain = getGeographyMeta("mountain");
    const beach = getGeographyMeta("beach");
    const forest = getGeographyMeta("forest");
    const desert = getGeographyMeta("desert");

    assert.equal(mountain.pluralLabel, "Mountains");
    assert.equal(mountain.accentColor, "#f8fafc");
    assert.equal(mountain.strokeColor, "#1e293b");
    assert.equal(beach.accentColor, "#1d4ed8");
    assert.equal(forest.accentColor, "#16a34a");
    assert.equal(desert.accentColor, "#facc15");
    assert.ok(beach.badgeClass.includes("blue"));
  });
});
