import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildJumpMilestones,
  computeRowIndexForItem,
  getGalleryColumnCount,
} from "../src/lib/gallery-helpers";

describe("gallery pagination & jump-to helpers", () => {
  it("computes responsive grid columns and row indices for 400+ items", () => {
    assert.equal(getGalleryColumnCount(1280), 4);
    assert.equal(getGalleryColumnCount(960), 3);
    assert.equal(getGalleryColumnCount(640), 2);
    assert.equal(getGalleryColumnCount(400), 1);

    // Item #1 -> row 0; Item #400 in 4-col grid -> row 99
    assert.equal(computeRowIndexForItem(1, 4), 0);
    assert.equal(computeRowIndexForItem(4, 4), 0);
    assert.equal(computeRowIndexForItem(5, 4), 1);
    assert.equal(computeRowIndexForItem(400, 4), 99);
    assert.equal(computeRowIndexForItem(257, 4), 64);
  });

  it("builds milestone jump points cleanly across large galleries", () => {
    assert.deepEqual(buildJumpMilestones(12), []);
    assert.deepEqual(buildJumpMilestones(400), [
      1, 50, 100, 150, 200, 250, 300, 350, 400,
    ]);
    assert.deepEqual(buildJumpMilestones(415), [
      1, 50, 100, 150, 200, 250, 300, 350, 400, 415,
    ]);
  });
});
