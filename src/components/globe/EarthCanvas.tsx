"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { finishCameraTransition, selectLocation } from "@/store/globeSlice";
import {
  clampLatitude,
  EARTH_CONTINENTS,
  normalizeLongitude,
  projectPoint,
  projectPolygonToSvgPath,
  shortestLongitudeDelta,
} from "@/lib/earth-projection";
import { getGeographyMeta } from "@/lib/geography";
import type { LocationWithMediaDTO } from "@/types/geoorbit";

const SVG_SIZE = 600;
const CENTER = SVG_SIZE / 2;
const BASE_RADIUS = 242;

// High-detail source texture buffer + smooth sphere projection canvas
const SRC_W = 1440;
const SRC_H = 720;
const TEX_SIZE = 320;
const TEX_HALF = TEX_SIZE / 2;
const TEX_R = TEX_HALF - 2;

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

interface TypedSphereGrid {
  count: number;
  nx: Float32Array;
  ny: Float32Array;
  nz: Float32Array;
  shade: Float32Array;
  dstOffset: Int32Array;
}

function buildTypedSphereGrid(): TypedSphereGrid {
  const maxCount = TEX_SIZE * TEX_SIZE;
  const nxArr = new Float32Array(maxCount);
  const nyArr = new Float32Array(maxCount);
  const nzArr = new Float32Array(maxCount);
  const shadeArr = new Float32Array(maxCount);
  const dstArr = new Int32Array(maxCount);

  // Upper-left-front sun direction matching reference planetary lighting
  const sunX = -0.42;
  const sunY = 0.36;
  const sunZ = 0.83;

  let count = 0;
  for (let py = 0; py < TEX_SIZE; py++) {
    const ny = (TEX_HALF - py) / TEX_R;
    for (let px = 0; px < TEX_SIZE; px++) {
      const nx = (px - TEX_HALF) / TEX_R;
      const r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;

      const nz = Math.sqrt(1 - r2);
      const diffuse = Math.max(0, nx * sunX + ny * sunY + nz * sunZ);
      const limb = Math.pow(nz, 0.34);
      const shade = (0.28 + 0.86 * diffuse) * (0.48 + 0.56 * limb);

      nxArr[count] = nx;
      nyArr[count] = ny;
      nzArr[count] = nz;
      shadeArr[count] = shade;
      dstArr[count] = (py * TEX_SIZE + px) * 4;
      count++;
    }
  }

  return {
    count,
    nx: nxArr.subarray(0, count),
    ny: nyArr.subarray(0, count),
    nz: nzArr.subarray(0, count),
    shade: shadeArr.subarray(0, count),
    dstOffset: dstArr.subarray(0, count),
  };
}

const SPHERE_GRID = buildTypedSphereGrid();

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export const EarthCanvas = memo(function EarthCanvas() {
  const dispatch = useAppDispatch();
  const { locations, selectedLocationId, cameraState } = useAppSelector(
    (state) => state.globe
  );

  const stageRef = useRef<HTMLDivElement | null>(null);
  const sphereCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const svgOverlayRef = useRef<SVGSVGElement | null>(null);
  const pinGroupRefs = useRef<Record<string, SVGGElement | null>>({});

  const [textureReady, setTextureReady] = useState(false);
  const [hoveredPin, setHoveredPin] = useState<LocationWithMediaDTO | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);

  // Mutable animation state updated at locked 60fps without React re-renders
  const animStateRef = useRef({
    lat: cameraState.lat,
    lng: cameraState.lng,
    zoom: 1,
    expandProgress: 0.001,
    hasExpanded: false,
    isZoomed: cameraState.isZoomed,
    isTransitioning: cameraState.isTransitioning,
    flyActive: false,
    flyStartTime: 0,
    flyDuration: 850,
    flyFromLat: cameraState.lat,
    flyFromLng: cameraState.lng,
    flyFromZoom: 1,
    flyToLat: cameraState.lat,
    flyDeltaLng: 0,
    flyToZoom: 1,
    isDragging: false,
  });

  const locationsRef = useRef(locations);
  locationsRef.current = locations;

  const selectedIdRef = useRef(selectedLocationId);
  selectedIdRef.current = selectedLocationId;

  const sourcePixelsRef = useRef<Uint8ClampedArray | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);

  const dragPointerRef = useRef({ active: false, lastX: 0, lastY: 0 });

  // Sync Redux camera transitions into the mutable 60fps animation state
  useEffect(() => {
    const s = animStateRef.current;
    s.isZoomed = cameraState.isZoomed;
    s.isTransitioning = cameraState.isTransitioning;

    if (cameraState.isTransitioning) {
      s.flyActive = true;
      s.flyStartTime = performance.now();
      s.flyFromLat = s.lat;
      s.flyFromLng = s.lng;
      s.flyFromZoom = s.zoom;
      s.flyToLat = clampLatitude(cameraState.lat);
      s.flyDeltaLng = shortestLongitudeDelta(s.lng, cameraState.lng);
      s.flyToZoom = cameraState.isZoomed ? 1.28 : 1;
    }
  }, [
    cameraState.lat,
    cameraState.lng,
    cameraState.isZoomed,
    cameraState.isTransitioning,
  ]);

  // Load NASA Blue Marble texture once into a 1440x720 pixel buffer
  useEffect(() => {
    let cancelled = false;
    const img = new window.Image();
    img.src = "/textures/earth-blue-marble.jpg";

    img.onload = () => {
      if (cancelled) return;
      const srcCanvas = document.createElement("canvas");
      srcCanvas.width = SRC_W;
      srcCanvas.height = SRC_H;
      const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
      if (!srcCtx) return;

      srcCtx.drawImage(img, 0, 0, SRC_W, SRC_H);
      sourcePixelsRef.current = srcCtx.getImageData(0, 0, SRC_W, SRC_H).data;

      const outCanvas = sphereCanvasRef.current;
      const outCtx = outCanvas?.getContext("2d");
      if (outCtx) {
        imageDataRef.current = outCtx.createImageData(TEX_SIZE, TEX_SIZE);
      }
      setTextureReady(true);
    };

    return () => {
      cancelled = true;
    };
  }, []);

  // Unified locked-60fps animation loop: expansion + orbit/fly-to + bilinear sphere + SVG pins
  useEffect(() => {
    let rafId = 0;
    const mountTime = performance.now();
    let prevTime = mountTime;
    const expandDuration = 760;

    const renderSphere = (centerLat: number, centerLng: number) => {
      const src = sourcePixelsRef.current;
      const canvas = sphereCanvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!src || !canvas || !ctx) return;

      if (!imageDataRef.current) {
        imageDataRef.current = ctx.createImageData(TEX_SIZE, TEX_SIZE);
      }
      const imgData = imageDataRef.current;
      const out = imgData.data;

      const phi0 = centerLat * DEG_TO_RAD;
      const sinPhi0 = Math.sin(phi0);
      const cosPhi0 = Math.cos(phi0);

      const { count, nx, ny, nz, shade, dstOffset } = SPHERE_GRID;
      const srcWMinus1 = SRC_W - 1;
      const srcHMinus1 = SRC_H - 1;

      for (let i = 0; i < count; i++) {
        const x = nx[i];
        const y = ny[i];
        const z = nz[i];

        const sinPhi = y * cosPhi0 + z * sinPhi0;
        const clampedSin = sinPhi > 1 ? 1 : sinPhi < -1 ? -1 : sinPhi;
        const latDeg = Math.asin(clampedSin) * RAD_TO_DEG;
        const dLngDeg =
          Math.atan2(x, z * cosPhi0 - y * sinPhi0) * RAD_TO_DEG;

        // Normalize longitude cleanly into [0, SRC_W)
        let lng = centerLng + dLngDeg;
        lng = (((lng + 180) % 360) + 360) % 360;
        const uFloat = (lng / 360) * SRC_W;
        const vFloat = ((90 - latDeg) / 180) * srcHMinus1;

        const u0 = Math.floor(uFloat) % SRC_W;
        const u1 = u0 === srcWMinus1 ? 0 : u0 + 1;
        const fx = uFloat - Math.floor(uFloat);
        const invFx = 1 - fx;

        const v0 = vFloat < 0 ? 0 : vFloat >= srcHMinus1 ? srcHMinus1 : Math.floor(vFloat);
        const v1 = v0 === srcHMinus1 ? srcHMinus1 : v0 + 1;
        const fy = vFloat - v0;
        const invFy = 1 - fy;

        const w00 = invFx * invFy;
        const w10 = fx * invFy;
        const w01 = invFx * fy;
        const w11 = fx * fy;

        const row0 = v0 * SRC_W;
        const row1 = v1 * SRC_W;
        const i00 = (row0 + u0) * 4;
        const i10 = (row0 + u1) * 4;
        const i01 = (row1 + u0) * 4;
        const i11 = (row1 + u1) * 4;

        const s = shade[i];
        const r =
          (src[i00] * w00 +
            src[i10] * w10 +
            src[i01] * w01 +
            src[i11] * w11) *
          s *
          1.05;
        const g =
          (src[i00 + 1] * w00 +
            src[i10 + 1] * w10 +
            src[i01 + 1] * w01 +
            src[i11 + 1] * w11) *
          s *
          1.08;
        const b =
          (src[i00 + 2] * w00 +
            src[i10 + 2] * w10 +
            src[i01 + 2] * w01 +
            src[i11 + 2] * w11) *
          s *
          1.12;

        const dst = dstOffset[i];
        out[dst] = r > 255 ? 255 : r;
        out[dst + 1] = g > 255 ? 255 : g;
        out[dst + 2] = b > 255 ? 255 : b;
        out[dst + 3] = 255;
      }

      ctx.putImageData(imgData, 0, 0);
    };

    const syncPinsAndScale = () => {
      const s = animStateRef.current;
      const radius = BASE_RADIUS * s.zoom;
      const scalePct = s.zoom * s.expandProgress;

      if (stageRef.current) {
        stageRef.current.style.transform = `scale(${scalePct.toFixed(4)})`;
      }

      const locs = locationsRef.current;
      for (let i = 0; i < locs.length; i++) {
        const loc = locs[i];
        const el = pinGroupRefs.current[loc.id];
        if (!el) continue;

        if (!s.hasExpanded) {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
          continue;
        }

        const pt = projectPoint(
          loc.latitude,
          loc.longitude,
          s.lat,
          s.lng,
          BASE_RADIUS,
          CENTER,
          CENTER
        );

        if (!pt.visible) {
          el.style.opacity = "0";
          el.style.pointerEvents = "none";
        } else {
          const opacity = Math.min(1, 0.35 + pt.depth * 0.9);
          el.setAttribute(
            "transform",
            `translate(${pt.x.toFixed(2)}, ${pt.y.toFixed(2)})`
          );
          el.style.opacity = opacity.toFixed(2);
          el.style.pointerEvents = "auto";
        }
      }

      // Keep radius reference live for any future zoom scale adjustments
      void radius;
    };

    const frame = (now: number) => {
      rafId = window.requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      const s = animStateRef.current;

      // 1. Radius expansion from 0 -> 1
      if (!s.hasExpanded) {
        const rawExpand = Math.min(1, (now - mountTime) / expandDuration);
        s.expandProgress = Math.max(0.001, easeOutCubic(rawExpand));
        if (rawExpand >= 1) {
          s.hasExpanded = true;
          s.expandProgress = 1;
        }
      }

      // 2. Smooth fly-to or orbital rotation
      if (s.flyActive) {
        const rawFly = Math.min(1, (now - s.flyStartTime) / s.flyDuration);
        const t = easeInOutCubic(rawFly);
        s.lat = s.flyFromLat + (s.flyToLat - s.flyFromLat) * t;
        s.lng = normalizeLongitude(s.flyFromLng + s.flyDeltaLng * t);
        s.zoom = s.flyFromZoom + (s.flyToZoom - s.flyFromZoom) * t;

        if (rawFly >= 1) {
          s.flyActive = false;
          if (s.isTransitioning) {
            s.isTransitioning = false;
            dispatch(finishCameraTransition());
          }
        }
      } else if (s.hasExpanded && !s.isZoomed && !s.isDragging) {
        s.lng = normalizeLongitude(s.lng + dt * 5.8);
      }

      renderSphere(s.lat, s.lng);
      syncPinsAndScale();
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [dispatch]);

  // Pointer drag-to-spin handlers
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if ((e.target as HTMLElement).dataset?.pin === "true") return;
      e.currentTarget.setPointerCapture(e.pointerId);
      dragPointerRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
      animStateRef.current.isDragging = true;
      setIsDragging(true);
    },
    []
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragPointerRef.current.active) return;
      const dx = e.clientX - dragPointerRef.current.lastX;
      const dy = e.clientY - dragPointerRef.current.lastY;
      dragPointerRef.current.lastX = e.clientX;
      dragPointerRef.current.lastY = e.clientY;

      const s = animStateRef.current;
      s.flyActive = false;
      s.lng = normalizeLongitude(s.lng - dx * 0.32);
      s.lat = clampLatitude(s.lat + dy * 0.28);
    },
    []
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragPointerRef.current.active) return;
      dragPointerRef.current.active = false;
      animStateRef.current.isDragging = false;
      setIsDragging(false);
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    },
    []
  );

  const handlePinSelect = useCallback(
    (loc: LocationWithMediaDTO) => {
      dispatch(
        selectLocation({
          locationId: loc.id,
          lat: loc.latitude,
          lng: loc.longitude,
        })
      );
    },
    [dispatch]
  );

  // Instant static SVG fallback shown only during the ~10ms before Blue Marble decodes
  const fallbackSvgShapes = textureReady
    ? null
    : (() => {
        const land: string[] = [];
        const ice: string[] = [];
        const desert: string[] = [];
        const water: string[] = [];
        for (const shape of EARTH_CONTINENTS) {
          for (const ring of shape.rings) {
            const d = projectPolygonToSvgPath(
              ring,
              cameraState.lat,
              cameraState.lng,
              BASE_RADIUS,
              CENTER,
              CENTER
            );
            if (!d) continue;
            if (shape.kind === "ice") ice.push(d);
            else if (shape.kind === "desert") desert.push(d);
            else if (shape.kind === "water") water.push(d);
            else if (shape.kind === "land") land.push(d);
          }
        }
        return { land, ice, desert, water };
      })();

  const sphereDiameterPct = `${((BASE_RADIUS * 2) / SVG_SIZE) * 100}%`;

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      {/* Aspect-square Earth viewport (>=50% of viewport height on desktop) */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={[
          "relative aspect-square w-full max-h-[76vh] max-w-[76vh] touch-none select-none",
          isDragging ? "cursor-grabbing" : "cursor-grab",
        ].join(" ")}
      >
        {/* Expanding GPU-composited Earth stage (scale 0 -> 1, zero React re-renders) */}
        <div
          ref={stageRef}
          style={{ transform: "scale(0.001)" }}
          className="relative h-full w-full will-change-transform"
        >
          {/* Outer Cyan Atmospheric Glow */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              width: "90%",
              height: "90%",
              background:
                "radial-gradient(circle, rgba(56,189,248,0) 64%, rgba(14,165,233,0.34) 84%, rgba(103,232,249,0.55) 92%, rgba(56,189,248,0) 100%)",
            }}
          />

          {/* Smooth Bilinear-Filtered NASA Blue Marble Sphere */}
          <canvas
            ref={sphereCanvasRef}
            width={TEX_SIZE}
            height={TEX_SIZE}
            style={{
              width: sphereDiameterPct,
              height: sphereDiameterPct,
              opacity: textureReady ? 1 : 0,
            }}
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-200"
          />

          {/* Pure SVG Vector Base (before decode) + Atmospheric Rim + Synchronized Pins */}
          <svg
            ref={svgOverlayRef}
            viewBox={`0 0 ${SVG_SIZE} ${SVG_SIZE}`}
            role="img"
            aria-label="Interactive Cloud-Free Earth"
            className="absolute inset-0 h-full w-full"
          >
            <defs>
              <radialGradient id="wv-ocean" cx="34%" cy="30%" r="74%">
                <stop offset="0%" stopColor="#1b6da8" />
                <stop offset="35%" stopColor="#0d4a7c" />
                <stop offset="72%" stopColor="#072b4e" />
                <stop offset="100%" stopColor="#031224" />
              </radialGradient>
              <linearGradient id="wv-land" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#3f7d45" />
                <stop offset="50%" stopColor="#2c6336" />
                <stop offset="100%" stopColor="#1f4b2c" />
              </linearGradient>
              <linearGradient id="wv-desert" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#c7a267" stopOpacity="0.82" />
                <stop offset="100%" stopColor="#a67c47" stopOpacity="0.78" />
              </linearGradient>
              <linearGradient id="wv-ice" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#f1f5f9" />
                <stop offset="100%" stopColor="#cbd5e1" />
              </linearGradient>
              <radialGradient id="wv-rim" cx="50%" cy="50%" r="50%">
                <stop offset="86%" stopColor="#38bdf8" stopOpacity="0" />
                <stop offset="96%" stopColor="#67e8f9" stopOpacity="0.34" />
                <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.62" />
              </radialGradient>
              <clipPath id="wv-earth-clip">
                <circle cx={CENTER} cy={CENTER} r={BASE_RADIUS} />
              </clipPath>
            </defs>

            {fallbackSvgShapes ? (
              <g clipPath="url(#wv-earth-clip)">
                <circle
                  cx={CENTER}
                  cy={CENTER}
                  r={BASE_RADIUS}
                  fill="url(#wv-ocean)"
                />
                {fallbackSvgShapes.land.map((d, i) => (
                  <path key={`land-${i}`} d={d} fill="url(#wv-land)" />
                ))}
                {fallbackSvgShapes.desert.map((d, i) => (
                  <path key={`desert-${i}`} d={d} fill="url(#wv-desert)" />
                ))}
                {fallbackSvgShapes.water.map((d, i) => (
                  <path key={`water-${i}`} d={d} fill="#0c4878" />
                ))}
                {fallbackSvgShapes.ice.map((d, i) => (
                  <path key={`ice-${i}`} d={d} fill="url(#wv-ice)" />
                ))}
              </g>
            ) : null}

            {/* Atmospheric Fresnel Rim & Crisp Horizon */}
            <circle
              cx={CENTER}
              cy={CENTER}
              r={BASE_RADIUS}
              fill="url(#wv-rim)"
              className="pointer-events-none"
            />
            <circle
              cx={CENTER}
              cy={CENTER}
              r={BASE_RADIUS}
              fill="none"
              stroke="rgba(125, 211, 252, 0.5)"
              strokeWidth="1.2"
              className="pointer-events-none"
            />

            {/* Synchronized Glowing Geolocation Pins */}
            <g>
              {locations.map((loc) => {
                const meta = getGeographyMeta(loc.geographyType);
                const isSelected = loc.id === selectedLocationId;
                const pinColor = isSelected ? "#67e8f9" : meta.accentColor;

                return (
                  <g
                    key={loc.id}
                    ref={(el) => {
                      pinGroupRefs.current[loc.id] = el;
                    }}
                    style={{ opacity: 0, pointerEvents: "none" }}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredPin(loc)}
                    onMouseLeave={() => setHoveredPin(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePinSelect(loc);
                    }}
                  >
                    <circle
                      data-pin="true"
                      r={isSelected ? 14 : 9}
                      fill={pinColor}
                      opacity={isSelected ? 0.32 : 0.2}
                    >
                      <animate
                        attributeName="r"
                        values={isSelected ? "8;18;8" : "6;12;6"}
                        dur={isSelected ? "1.6s" : "2.4s"}
                        repeatCount="indefinite"
                      />
                      <animate
                        attributeName="opacity"
                        values="0.45;0.05;0.45"
                        dur={isSelected ? "1.6s" : "2.4s"}
                        repeatCount="indefinite"
                      />
                    </circle>
                    <circle
                      data-pin="true"
                      r={isSelected ? 5.5 : 4.2}
                      fill={pinColor}
                      stroke="#f8fafc"
                      strokeWidth="1.5"
                    />
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      </div>

      <AnimatePresence>
        {hoveredPin ? (
          <motion.div
            key={hoveredPin.id}
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="pointer-events-none absolute bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-xl border border-cyan-300/35 bg-slate-950/90 px-3.5 py-2 text-center shadow-xl backdrop-blur-md"
          >
            <p className="text-xs font-semibold text-white">
              {getGeographyMeta(hoveredPin.geographyType).emoji}{" "}
              {hoveredPin.name}
            </p>
            <p className="text-[11px] text-cyan-200/80">
              {hoveredPin.country} • {hoveredPin.mediaCount}{" "}
              {hoveredPin.mediaCount === 1 ? "item" : "items"}
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
});
