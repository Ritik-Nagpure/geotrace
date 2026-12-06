export interface ProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
  depth: number;
}

export type LonLatRing = ReadonlyArray<readonly [number, number]>;

export type SurfaceShapeKind =
  | "land"
  | "ice"
  | "desert"
  | "forest"
  | "tundra"
  | "highland"
  | "water";

export interface ContinentShape {
  id: string;
  name: string;
  kind: SurfaceShapeKind;
  rings: ReadonlyArray<LonLatRing>;
}

const DEG_TO_RAD = Math.PI / 180;

export function normalizeLongitude(lng: number): number {
  let wrapped = (((lng + 180) % 360) + 360) % 360 - 180;
  if (wrapped === -180) wrapped = 180;
  return wrapped;
}

export function shortestLongitudeDelta(fromLng: number, toLng: number): number {
  return ((((toLng - fromLng) % 360) + 540) % 360) - 180;
}

export function clampLatitude(lat: number): number {
  return Math.max(-85, Math.min(85, lat));
}

/**
 * Projects a geographic coordinate (lat, lng in degrees) onto a 2D SVG canvas
 * using a 3D spherical orthographic projection centered at (centerLat, centerLng).
 */
export function projectPoint(
  lat: number,
  lng: number,
  centerLat: number,
  centerLng: number,
  radius: number,
  cx: number,
  cy: number
): ProjectedPoint {
  const phi = lat * DEG_TO_RAD;
  const lambda = lng * DEG_TO_RAD;
  const phi0 = centerLat * DEG_TO_RAD;
  const lambda0 = centerLng * DEG_TO_RAD;

  const dLambda = lambda - lambda0;
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinPhi0 = Math.sin(phi0);
  const cosPhi0 = Math.cos(phi0);
  const cosDLambda = Math.cos(dLambda);

  const cosC = sinPhi0 * sinPhi + cosPhi0 * cosPhi * cosDLambda;

  const unitX = cosPhi * Math.sin(dLambda);
  const unitY = cosPhi0 * sinPhi - sinPhi0 * cosPhi * cosDLambda;

  return {
    x: cx + unitX * radius,
    y: cy - unitY * radius,
    visible: cosC >= 0,
    depth: cosC,
  };
}

/**
 * Exact inverse of the orthographic projection: maps normalized sphere coordinates
 * (nx right, ny up, nz toward camera) back to geographic (lat, lng) in degrees.
 */
export function inverseOrthographic(
  nx: number,
  ny: number,
  nz: number,
  centerLat: number,
  centerLng: number
): { lat: number; lng: number } {
  const phi0 = centerLat * DEG_TO_RAD;
  const sinPhi0 = Math.sin(phi0);
  const cosPhi0 = Math.cos(phi0);

  const sinPhi = Math.max(-1, Math.min(1, ny * cosPhi0 + nz * sinPhi0));
  const phi = Math.asin(sinPhi);
  const dLambda = Math.atan2(nx, nz * cosPhi0 - ny * sinPhi0);

  return {
    lat: phi / DEG_TO_RAD,
    lng: normalizeLongitude(centerLng + dLambda / DEG_TO_RAD),
  };
}

function subdivideRing(
  ring: LonLatRing,
  maxStepDeg = 2.8
): Array<readonly [number, number]> {
  const out: Array<readonly [number, number]> = [];
  for (let i = 0; i < ring.length; i++) {
    const [lng1, lat1] = ring[i];
    const [lng2, lat2] = ring[(i + 1) % ring.length];
    out.push([lng1, lat1]);

    const dist = Math.hypot(lng2 - lng1, lat2 - lat1);
    if (dist > maxStepDeg) {
      const steps = Math.ceil(dist / maxStepDeg);
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        out.push([lng1 + (lng2 - lng1) * t, lat1 + (lat2 - lat1) * t]);
      }
    }
  }
  return out;
}

function clampToLimb(
  x: number,
  y: number,
  cx: number,
  cy: number,
  radius: number
): { x: number; y: number } {
  const dx = x - cx;
  const dy = y - cy;
  const len = Math.hypot(dx, dy) || 1;
  return {
    x: cx + (dx / len) * radius,
    y: cy + (dy / len) * radius,
  };
}

/**
 * Projects a pre-subdivided closed polygon onto the orthographic sphere with
 * interpolated horizon crossings so coastline edges hug the curved limb cleanly.
 */
export function projectPolygonToSvgPath(
  ring: LonLatRing,
  centerLat: number,
  centerLng: number,
  radius: number,
  cx: number,
  cy: number
): string {
  if (ring.length < 3) return "";

  const projected: ProjectedPoint[] = new Array(ring.length);
  let visibleCount = 0;

  for (let i = 0; i < ring.length; i++) {
    const [lng, lat] = ring[i];
    const p = projectPoint(lat, lng, centerLat, centerLng, radius, cx, cy);
    projected[i] = p;
    if (p.visible) visibleCount++;
  }

  if (visibleCount === 0) return "";

  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < projected.length; i++) {
    const curr = projected[i];
    const next = projected[(i + 1) % projected.length];

    if (curr.visible) {
      pts.push({ x: curr.x, y: curr.y });
    } else {
      pts.push(clampToLimb(curr.x, curr.y, cx, cy, radius));
    }

    // Insert accurate horizon crossing point when an edge crosses depth = 0
    if (curr.visible !== next.visible) {
      const denom = curr.depth - next.depth;
      const t = denom !== 0 ? curr.depth / denom : 0.5;
      const ix = curr.x + (next.x - curr.x) * t;
      const iy = curr.y + (next.y - curr.y) * t;
      pts.push(clampToLimb(ix, iy, cx, cy, radius));
    }
  }

  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
  }
  return `${d} Z`;
}

/**
 * Generates subtle latitude and longitude graticule paths for spatial reference.
 */
export function buildGraticulePaths(
  centerLat: number,
  centerLng: number,
  radius: number,
  cx: number,
  cy: number
): string[] {
  const paths: string[] = [];
  const latLines = [-60, -30, 0, 30, 60];
  const lngLines = [-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150, 180];

  for (const lat of latLines) {
    let segment = "";
    for (let lng = -180; lng <= 180; lng += 6) {
      const p = projectPoint(lat, lng, centerLat, centerLng, radius, cx, cy);
      if (p.visible) {
        segment += segment
          ? ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
          : `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      } else if (segment) {
        paths.push(segment);
        segment = "";
      }
    }
    if (segment) paths.push(segment);
  }

  for (const lng of lngLines) {
    let segment = "";
    for (let lat = -84; lat <= 84; lat += 6) {
      const p = projectPoint(lat, lng, centerLat, centerLng, radius, cx, cy);
      if (p.visible) {
        segment += segment
          ? ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
          : `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
      } else if (segment) {
        paths.push(segment);
        segment = "";
      }
    }
    if (segment) paths.push(segment);
  }

  return paths;
}

/**
 * Scales globe location markers inversely with zoom level: larger when zoomed out
 * for readability across the globe, and downsized when zoomed in close.
 */
export function computeMarkerScale(
  zoom: number,
  minZoom = 0.75,
  maxZoom = 5.0
): number {
  const span = Math.max(0.001, maxZoom - minZoom);
  const t = Math.max(0, Math.min(1, (zoom - minZoom) / span));
  return Number((1.2 - t * 0.75).toFixed(3));
}

const RAW_CONTINENTS: ReadonlyArray<ContinentShape> = [
  {
    id: "north-america",
    name: "North America",
    kind: "land",
    rings: [
      [
        [-168, 65.6], [-164, 67.5], [-162, 70.2], [-156, 71.3], [-148, 70.4],
        [-137, 69.5], [-128, 70.6], [-121, 69.6], [-110, 68.5], [-98, 69.2],
        [-94, 71.0], [-86, 70.0], [-82, 66.0], [-88, 64.0], [-93, 62.5],
        [-94, 58.8], [-88, 56.5], [-81, 54.8], [-79, 51.6], [-79, 54.6],
        [-77, 58.2], [-77, 62.2], [-70, 61.5], [-66, 58.5], [-64, 60.2],
        [-58, 55.2], [-55.6, 52.0], [-60, 50.2], [-64.5, 49.0], [-60.5, 46.8],
        [-64, 45.2], [-67, 45.0], [-70, 43.5], [-70.2, 41.8], [-74, 40.5],
        [-75.5, 37.5], [-75.5, 35.2], [-79, 33.2], [-81.3, 30.8], [-80.2, 27.0],
        [-80.2, 25.2], [-81.8, 26.2], [-82.7, 28.1], [-84.2, 30.0], [-88.8, 30.2],
        [-90.2, 29.1], [-94.2, 29.5], [-97.2, 27.6], [-97.4, 25.8], [-97.6, 22.4],
        [-96.2, 19.2], [-93.5, 18.4], [-90.8, 19.8], [-90.2, 21.3], [-87.0, 21.5],
        [-87.5, 19.2], [-88.2, 16.0], [-85.5, 15.8], [-83.4, 15.0], [-83.6, 11.2],
        [-82.8, 9.6], [-80.0, 9.4], [-77.5, 8.6], [-78.2, 7.6], [-80.5, 8.5],
        [-82.8, 8.3], [-85.7, 10.4], [-87.5, 12.8], [-91.2, 14.0], [-94.8, 16.0],
        [-98.5, 16.4], [-104.2, 19.0], [-105.5, 21.6], [-107.2, 24.5], [-110.8, 27.9],
        [-114.2, 31.4], [-112.5, 28.5], [-111.0, 24.5], [-109.9, 22.9], [-112.0, 25.5],
        [-114.8, 28.0], [-117.1, 32.5], [-120.5, 34.5], [-122.5, 37.8], [-124.4, 40.5],
        [-124.2, 44.6], [-124.7, 48.3], [-123.0, 49.2], [-128.0, 51.5], [-131.0, 54.6],
        [-135.5, 57.5], [-139.5, 59.6], [-146.8, 60.5], [-150.5, 59.8], [-154.0, 58.2],
        [-159.5, 56.0], [-163.5, 55.0], [-161.5, 57.5], [-165.5, 60.2], [-164.8, 63.1],
        [-166.2, 64.5],
      ],
      // Baffin Island
      [
        [-84, 72.5], [-74, 73.5], [-67, 70.0], [-62, 66.2], [-66, 62.5],
        [-74, 64.0], [-78, 66.5], [-84, 70.0],
      ],
      // Newfoundland
      [
        [-59.2, 47.6], [-56.0, 51.5], [-53.0, 49.0], [-52.8, 46.8], [-56.0, 46.9],
      ],
      // Cuba
      [
        [-84.9, 21.9], [-82.5, 23.1], [-78.8, 22.4], [-75.5, 21.1], [-74.1, 20.2],
        [-77.5, 19.9], [-80.5, 21.7], [-83.2, 22.1],
      ],
      // Hispaniola
      [
        [-74.4, 18.5], [-72.8, 19.8], [-69.8, 19.6], [-68.3, 18.6], [-71.5, 17.6],
      ],
    ],
  },
  {
    id: "greenland",
    name: "Greenland",
    kind: "ice",
    rings: [
      [
        [-44, 59.8], [-41, 63.0], [-36, 66.0], [-25, 69.5], [-21, 73.0],
        [-18, 77.5], [-13, 81.4], [-28, 83.4], [-46, 82.8], [-60, 81.5],
        [-71, 77.5], [-66, 75.5], [-55, 73.0], [-52, 69.5], [-53, 66.5],
        [-51, 63.5], [-47, 60.8],
      ],
      // Iceland
      [
        [-24.0, 65.5], [-21.5, 66.3], [-16.0, 66.4], [-13.6, 65.1], [-16.0, 63.9],
        [-20.5, 63.6], [-22.7, 64.0],
      ],
    ],
  },
  {
    id: "south-america",
    name: "South America",
    kind: "land",
    rings: [
      [
        [-77.5, 8.6], [-75.5, 10.8], [-71.8, 12.2], [-68.0, 10.8], [-62.0, 10.6],
        [-58.0, 7.2], [-53.5, 5.2], [-50.2, 2.0], [-48.5, -0.5], [-43.0, -2.6],
        [-38.5, -3.7], [-35.2, -5.8], [-34.8, -8.0], [-38.4, -13.0], [-39.0, -17.5],
        [-41.0, -22.2], [-44.5, -23.0], [-48.2, -26.5], [-49.8, -29.5], [-52.6, -33.6],
        [-55.0, -34.9], [-57.8, -36.5], [-62.2, -39.0], [-65.0, -42.5], [-65.5, -45.0],
        [-67.5, -48.5], [-68.5, -52.5], [-66.5, -54.8], [-68.5, -55.8], [-72.0, -54.5],
        [-74.8, -51.5], [-75.2, -46.8], [-73.8, -42.5], [-73.5, -37.5], [-71.6, -33.0],
        [-71.2, -28.0], [-70.5, -23.5], [-70.3, -18.5], [-73.5, -16.2], [-77.1, -12.0],
        [-79.2, -8.5], [-81.3, -4.6], [-79.9, -2.2], [-80.8, 0.5], [-78.8, 3.0],
        [-77.4, 6.2],
      ],
    ],
  },
  {
    id: "europe",
    name: "Europe",
    kind: "land",
    rings: [
      [
        [-9.4, 38.7], [-9.0, 41.2], [-9.2, 43.1], [-5.8, 43.6], [-1.8, 43.4],
        [-1.3, 45.8], [-4.6, 48.4], [-1.8, 48.8], [1.6, 50.9], [4.2, 52.2],
        [6.8, 53.6], [8.5, 55.2], [8.6, 57.1], [10.6, 57.7], [10.2, 55.2],
        [12.6, 55.6], [13.2, 54.0], [18.5, 54.6], [21.0, 56.0], [24.0, 57.0],
        [24.5, 59.4], [28.0, 60.2], [22.0, 60.5], [21.5, 63.5], [25.0, 65.5],
        [21.0, 64.8], [18.0, 62.5], [18.2, 59.3], [16.2, 56.6], [12.8, 56.0],
        [11.0, 58.5], [10.5, 59.9], [7.5, 58.0], [5.2, 60.4], [6.5, 62.5],
        [11.0, 65.0], [15.0, 68.5], [20.5, 70.2], [26.0, 71.1], [31.2, 70.2],
        [33.5, 69.2], [40.5, 67.5], [44.0, 66.5], [50.0, 68.2], [58.5, 69.5],
        [61.0, 64.0], [60.0, 55.0], [52.0, 50.0], [47.8, 46.2], [41.0, 45.2],
        [38.0, 46.8], [34.5, 45.2], [32.8, 46.2], [30.5, 46.3], [28.6, 44.5],
        [27.8, 42.2], [29.0, 41.1], [26.2, 40.5], [24.0, 40.3], [22.9, 39.2],
        [24.0, 38.0], [22.4, 36.6], [21.4, 37.8], [20.2, 39.6], [19.4, 41.4],
        [16.2, 43.5], [13.7, 45.6], [12.4, 44.5], [14.0, 42.5], [16.5, 41.2],
        [18.4, 40.1], [17.2, 39.4], [15.7, 38.0], [15.5, 39.5], [13.5, 41.2],
        [11.2, 43.0], [9.0, 44.4], [6.5, 43.3], [3.2, 42.5], [1.9, 41.2],
        [0.0, 38.8], [-2.2, 36.8], [-5.5, 36.0], [-7.5, 37.0], [-8.9, 37.0],
      ],
      // Great Britain
      [
        [-5.6, 50.1], [-4.8, 51.4], [-3.2, 51.4], [-5.2, 51.9], [-4.1, 53.3],
        [-3.0, 54.5], [-4.8, 55.2], [-5.6, 57.0], [-5.0, 58.6], [-3.1, 58.6],
        [-1.8, 57.6], [-3.1, 56.1], [-1.5, 55.2], [0.2, 53.5], [1.7, 52.5],
        [1.4, 51.2], [-1.2, 50.7], [-3.5, 50.4],
      ],
      // Ireland
      [
        [-10.2, 51.8], [-9.8, 53.8], [-8.2, 54.6], [-6.2, 55.2], [-5.5, 54.2],
        [-6.1, 52.8], [-7.8, 51.9],
      ],
      // Sicily & Sardinia
      [
        [12.4, 38.1], [15.6, 38.2], [15.1, 36.7], [12.6, 37.5],
      ],
      [
        [8.3, 41.2], [9.7, 41.2], [9.6, 39.1], [8.4, 39.1],
      ],
    ],
  },
  {
    id: "africa",
    name: "Africa",
    kind: "land",
    rings: [
      [
        [-17.1, 14.7], [-16.5, 19.5], [-17.0, 21.5], [-13.5, 27.5], [-9.6, 30.4],
        [-7.6, 33.6], [-5.8, 35.8], [-2.0, 35.2], [3.0, 36.8], [8.5, 37.0],
        [10.8, 37.1], [10.6, 34.2], [13.2, 32.9], [16.5, 31.2], [20.1, 32.1],
        [25.1, 31.6], [30.0, 31.3], [32.5, 31.2], [33.8, 27.8], [35.5, 24.5],
        [37.2, 20.5], [39.5, 15.5], [43.2, 12.6], [45.0, 11.5], [49.0, 11.4],
        [51.3, 11.9], [50.2, 8.0], [46.5, 3.0], [41.5, -1.8], [39.7, -4.5],
        [40.5, -10.5], [40.6, -15.0], [36.8, -18.5], [34.9, -21.0], [35.4, -24.5],
        [32.6, -26.0], [31.0, -29.8], [28.0, -33.0], [25.6, -34.0], [20.0, -34.8],
        [18.4, -34.2], [17.8, -32.2], [15.0, -26.5], [14.4, -22.5], [12.0, -17.0],
        [13.2, -12.5], [12.8, -8.5], [11.8, -5.0], [9.4, 0.4], [9.7, 4.0],
        [7.2, 4.4], [3.4, 6.4], [-1.5, 5.0], [-7.5, 4.4], [-11.5, 6.8],
        [-13.8, 9.5], [-16.2, 12.2],
      ],
      // Madagascar
      [
        [44.1, -25.1], [43.2, -22.0], [44.4, -18.0], [47.5, -14.5], [49.3, -12.0],
        [50.4, -15.2], [49.2, -18.5], [47.6, -22.5], [46.8, -25.1],
      ],
    ],
  },
  {
    id: "asia",
    name: "Asia",
    kind: "land",
    rings: [
      [
        [26.2, 40.0], [29.0, 41.2], [35.5, 42.0], [41.6, 41.6], [41.0, 43.5],
        [44.5, 42.5], [48.2, 45.2], [53.0, 44.5], [56.5, 51.0], [60.0, 56.5],
        [62.0, 68.0], [68.5, 70.5], [73.0, 72.8], [84.0, 73.8], [96.0, 76.2],
        [104.3, 77.7], [114.0, 74.0], [126.0, 73.5], [140.0, 72.5], [158.0, 70.8],
        [176.0, 67.8], [179.5, 66.0], [173.0, 62.5], [163.0, 59.5], [162.5, 56.0],
        [156.7, 50.9], [155.0, 56.0], [150.0, 59.5], [142.0, 59.2], [137.0, 55.0],
        [141.2, 52.8], [137.5, 48.0], [135.2, 44.0], [131.8, 43.0], [129.0, 38.0],
        [129.0, 35.1], [126.3, 35.0], [126.2, 37.8], [123.5, 39.8], [121.5, 38.9],
        [118.2, 39.0], [120.5, 37.5], [122.6, 37.4], [119.5, 34.5], [121.8, 31.2],
        [121.0, 28.0], [118.0, 24.5], [114.1, 22.3], [110.2, 20.2], [107.0, 20.8],
        [109.2, 14.0], [107.0, 10.4], [104.8, 8.6], [102.5, 12.2], [100.3, 13.5],
        [99.8, 9.0], [103.5, 4.0], [103.8, 1.3], [101.2, 3.0], [98.5, 7.8],
        [96.5, 16.2], [94.3, 16.0], [92.2, 20.8], [89.0, 22.0], [86.8, 20.5],
        [82.2, 16.5], [80.2, 13.0], [79.2, 9.2], [77.5, 8.1], [75.8, 11.2],
        [73.2, 16.5], [72.8, 20.8], [70.2, 20.8], [68.8, 23.6], [66.8, 24.8],
        [61.8, 25.2], [56.8, 27.1], [52.0, 27.8], [49.5, 30.0], [48.2, 28.8],
        [50.8, 26.2], [51.5, 24.5], [55.5, 25.4], [56.4, 26.2], [59.8, 22.6],
        [57.5, 19.0], [53.5, 16.5], [46.0, 13.5], [43.4, 12.7], [41.5, 16.8],
        [39.0, 21.6], [35.0, 28.5], [34.2, 31.3], [35.8, 34.5], [36.0, 36.8],
        [30.5, 36.4], [27.0, 37.5],
      ],
      // Japan (Honshu / Hokkaido / Kyushu)
      [
        [130.0, 31.4], [131.5, 33.8], [135.2, 34.5], [138.8, 34.8], [140.9, 36.0],
        [141.5, 39.5], [141.4, 41.3], [139.8, 39.8], [137.0, 37.1], [133.5, 35.5],
        [130.8, 33.8],
      ],
      [
        [140.0, 41.8], [142.2, 45.4], [145.6, 43.3], [143.2, 42.0], [141.0, 41.5],
      ],
      // Sri Lanka & Taiwan
      [
        [79.7, 9.6], [81.6, 8.6], [81.8, 6.9], [80.4, 5.9], [79.8, 7.2],
      ],
      [
        [120.1, 22.9], [121.0, 25.2], [121.9, 24.8], [120.9, 22.0],
      ],
      // Sumatra, Java, Borneo, Sulawesi, Philippines
      [
        [95.3, 5.5], [99.8, 3.0], [104.5, -1.2], [105.9, -5.8], [102.2, -4.0], [97.8, 1.5],
      ],
      [
        [105.3, -6.5], [111.5, -6.9], [114.5, -7.8], [111.0, -8.2], [106.5, -7.4],
      ],
      [
        [109.0, 1.8], [115.2, 5.5], [118.8, 6.2], [117.8, 1.5], [116.0, -3.5], [111.0, -3.3],
      ],
      [
        [119.0, 1.2], [125.1, 1.6], [122.9, -4.8], [119.4, -5.5], [118.9, -1.5],
      ],
      [
        [120.0, 14.5], [122.2, 18.4], [124.2, 12.6], [126.4, 8.4], [122.0, 6.8], [119.9, 13.0],
      ],
    ],
  },
  {
    id: "australia",
    name: "Australia & Oceania",
    kind: "land",
    rings: [
      [
        [113.5, -22.2], [116.8, -20.5], [122.2, -17.8], [125.8, -14.2], [129.0, -14.5],
        [130.8, -12.3], [136.8, -12.2], [136.0, -15.2], [140.8, -17.5], [142.5, -10.7],
        [145.5, -15.5], [150.5, -22.2], [153.6, -28.2], [151.3, -33.8], [149.9, -37.5],
        [145.0, -38.5], [140.5, -38.0], [138.5, -35.2], [135.8, -34.8], [132.0, -32.2],
        [126.0, -32.3], [121.8, -33.9], [115.1, -34.3], [115.8, -31.9], [114.1, -27.5],
      ],
      // Tasmania
      [
        [144.7, -40.7], [148.3, -40.8], [147.8, -43.3], [145.2, -42.6],
      ],
      // New Guinea
      [
        [131.0, -1.5], [136.0, -2.5], [141.0, -2.6], [147.5, -6.5], [150.7, -10.4],
        [145.0, -8.2], [138.8, -8.3], [133.5, -4.2],
      ],
      // New Zealand South & North
      [
        [166.5, -46.2], [170.5, -43.0], [174.1, -41.3], [171.2, -44.5], [168.4, -46.6],
      ],
      [
        [172.7, -34.5], [178.5, -37.7], [175.3, -41.5], [173.8, -39.1], [174.8, -36.8],
      ],
    ],
  },
  {
    id: "antarctica",
    name: "Antarctica",
    kind: "ice",
    rings: [
      [
        [-180, -73], [-150, -76], [-120, -73], [-95, -72], [-75, -70],
        [-60, -64], [-55, -66], [-62, -73], [-42, -77], [-20, -73],
        [0, -70], [30, -69], [60, -67], [85, -66], [110, -66],
        [140, -67], [168, -71], [175, -77], [180, -75], [180, -85],
        [-180, -85],
      ],
    ],
  },
  // Inland seas carved cleanly over landmasses for authentic coastlines
  {
    id: "caspian-sea",
    name: "Caspian Sea",
    kind: "water",
    rings: [
      [
        [47.2, 45.5], [51.8, 46.8], [53.8, 43.5], [53.9, 37.2],
        [49.8, 37.2], [48.5, 40.5], [47.5, 43.2],
      ],
    ],
  },
  {
    id: "great-lakes",
    name: "Great Lakes",
    kind: "water",
    rings: [
      [
        [-92.1, 46.8], [-88.0, 48.6], [-84.5, 46.5], [-82.5, 45.8],
        [-82.0, 43.2], [-86.2, 42.0], [-87.6, 41.8], [-87.5, 45.2],
        [-89.5, 46.7],
      ],
    ],
  },
  // Realistic biome overlays (deserts, boreal forest, tundra, highlands)
  {
    id: "deserts",
    name: "Desert Belts",
    kind: "desert",
    rings: [
      // Sahara
      [
        [-16, 20], [-11, 29], [5, 33], [28, 30], [33, 21], [22, 16], [2, 16],
      ],
      // Arabian Desert
      [
        [36, 28], [48, 29], [57, 22], [50, 15], [41, 17],
      ],
      // Australian Outback
      [
        [118, -22], [137, -21], [139, -30], [121, -30],
      ],
      // Gobi & Taklamakan
      [
        [77, 40], [107, 44], [105, 37], [80, 36],
      ],
      // Mojave / Sonoran
      [
        [-117, 36], [-108, 34], [-109, 27], [-114, 29],
      ],
    ],
  },
  {
    id: "boreal-tundra",
    name: "Northern Boreal & Tundra",
    kind: "tundra",
    rings: [
      [
        [-160, 68], [-125, 68], [-98, 66], [-95, 58], [-128, 58], [-155, 62],
      ],
      [
        [62, 66], [105, 72], [155, 68], [160, 61], [115, 60], [65, 60],
      ],
    ],
  },
  {
    id: "highlands",
    name: "High Mountain Ranges",
    kind: "highland",
    rings: [
      // Himalayas & Tibetan Plateau
      [
        [73, 35], [98, 34], [101, 28], [78, 28],
      ],
      // Andes Spine
      [
        [-76, -8], [-68, -18], [-69, -44], [-73, -40],
      ],
      // Rockies
      [
        [-123, 55], [-110, 45], [-106, 35], [-114, 38],
      ],
    ],
  },
];

// Pre-subdivide all polygons once at module initialization so frame projection runs without GC churn
export const EARTH_CONTINENTS: ReadonlyArray<ContinentShape> =
  RAW_CONTINENTS.map((shape) => ({
    ...shape,
    rings: shape.rings.map((ring) => subdivideRing(ring, 2.8)),
  }));
