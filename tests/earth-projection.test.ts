import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildGraticulePaths,
  clampLatitude,
  computeMarkerScale,
  EARTH_CONTINENTS,
  inverseOrthographic,
  normalizeLongitude,
  projectPoint,
  projectPolygonToSvgPath,
  shortestLongitudeDelta,
} from "../src/lib/earth-projection";

describe("earth-projection", () => {
  it("projects the center coordinate directly to (cx, cy) with depth 1", () => {
    const pt = projectPoint(25, 45, 25, 45, 240, 300, 300);
    assert.equal(Math.round(pt.x), 300);
    assert.equal(Math.round(pt.y), 300);
    assert.equal(pt.visible, true);
    assert.ok(Math.abs(pt.depth - 1) < 1e-6);
  });

  it("marks antipodal coordinates as not visible on the back hemisphere", () => {
    const pt = projectPoint(0, 180, 0, 0, 240, 300, 300);
    assert.equal(pt.visible, false);
    assert.ok(pt.depth < 0);
  });

  it("normalizes longitudes and computes shortest delta across antimeridian", () => {
    assert.equal(normalizeLongitude(190), -170);
    assert.equal(normalizeLongitude(-190), 170);
    assert.equal(shortestLongitudeDelta(170, -170), 20);
    assert.equal(shortestLongitudeDelta(-170, 170), -20);
  });

  it("clamps extreme latitudes to [-85, 85]", () => {
    assert.equal(clampLatitude(95), 85);
    assert.equal(clampLatitude(-95), -85);
    assert.equal(clampLatitude(42.5), 42.5);
  });

  it("renders valid SVG path for visible continent and omits hidden back-side continent", () => {
    const europe = EARTH_CONTINENTS.find((c) => c.id === "europe");
    const antarctica = EARTH_CONTINENTS.find((c) => c.id === "antarctica");
    assert.ok(europe);
    assert.ok(antarctica);

    const visiblePath = projectPolygonToSvgPath(
      europe.rings[0],
      48,
      10,
      240,
      300,
      300
    );
    assert.ok(visiblePath.startsWith("M "));
    assert.ok(visiblePath.endsWith(" Z"));

    const hiddenPath = projectPolygonToSvgPath(
      antarctica.rings[0],
      85,
      0,
      240,
      300,
      300
    );
    assert.equal(hiddenPath, "");
  });

  it("inverts orthographic coordinates accurately back to (lat, lng)", () => {
    const pt = projectPoint(35.68, 139.77, 20, 120, 1, 0, 0);
    assert.equal(pt.visible, true);
    const inv = inverseOrthographic(pt.x, -pt.y, pt.depth, 20, 120);
    assert.ok(Math.abs(inv.lat - 35.68) < 1e-4);
    assert.ok(Math.abs(inv.lng - 139.77) < 1e-4);
  });

  it("builds visible graticule paths and defines valid continent rings & surface layers", () => {
    const graticules = buildGraticulePaths(20, 0, 240, 300, 300);
    assert.ok(graticules.length > 5);
    assert.ok(EARTH_CONTINENTS.length >= 7);
    const kinds = new Set(EARTH_CONTINENTS.map((c) => c.kind));
    assert.ok(kinds.has("land"));
    assert.ok(kinds.has("ice"));
    assert.ok(kinds.has("desert"));
    assert.ok(kinds.has("water"));
    for (const c of EARTH_CONTINENTS) {
      assert.ok(c.rings.length > 0);
      assert.ok(c.rings[0].length >= 4);
    }
  });

  it("downsizes marker scale when zoomed in and increases it when zoomed out", () => {
    const zoomedOutScale = computeMarkerScale(0.75);
    const midZoomScale = computeMarkerScale(2.5);
    const zoomedInScale = computeMarkerScale(5.0);

    assert.equal(zoomedOutScale, 1.2);
    assert.equal(zoomedInScale, 0.45);
    assert.ok(zoomedOutScale > midZoomScale);
    assert.ok(midZoomScale > zoomedInScale);
  });
});
