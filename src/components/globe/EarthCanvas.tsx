"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  backToOrbit,
  finishCameraTransition,
  selectLocation,
} from "@/store/globeSlice";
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

const MIN_ZOOM = 0.75;
const MAX_ZOOM = 5.0;

// Native NASA Blue Marble resolution
const SRC_W = 2048;
const SRC_H = 1024;

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

const SUN_X = -0.38;
const SUN_Y = 0.34;
const SUN_Z = 0.86;

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function clampZoom(z: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z));
}

export const EarthCanvas = memo(function EarthCanvas() {
  const dispatch = useAppDispatch();
  const { locations, selectedLocationId, cameraState } = useAppSelector(
    (state) => state.globe
  );

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const sphereCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const svgOverlayRef = useRef<SVGSVGElement | null>(null);
  const atmosphereCircleRef = useRef<SVGCircleElement | null>(null);
  const rimCircleRef = useRef<SVGCircleElement | null>(null);
  const horizonCircleRef = useRef<SVGCircleElement | null>(null);
  const pinGroupRefs = useRef<Record<string, SVGGElement | null>>({});

  const [bufferSize, setBufferSize] = useState({ w: 720, h: 420 });
  const [textureReady, setTextureReady] = useState(false);
  const [hoveredPin, setHoveredPin] = useState<LocationWithMediaDTO | null>(
    null
  );
  const [isDragging, setIsDragging] = useState(false);
  const [zoomPct, setZoomPct] = useState(100);

  const bufferSizeRef = useRef(bufferSize);
  bufferSizeRef.current = bufferSize;

  const animStateRef = useRef({
    lat: cameraState.lat,
    lng: cameraState.lng,
    zoom: 1,
    targetZoom: 1,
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

  const sourcePixelsRef = useRef<Uint8ClampedArray | null>(null);
  const imageDataRef = useRef<ImageData | null>(null);
  const lastRenderSigRef = useRef("");

  const dragPointerRef = useRef({ active: false, lastX: 0, lastY: 0 });
  const pinchDistRef = useRef<number | null>(null);

  // Measure viewport and maintain a crisp 0.55x aspect-matched render buffer
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const updateSize = () => {
      const vw = el.clientWidth || window.innerWidth;
      const vh = el.clientHeight || window.innerHeight;
      const maxDim = Math.max(vw, vh, 1);
      const scale = maxDim > 820 ? 820 / maxDim : 1;
      const w = Math.max(240, Math.round(vw * scale));
      const h = Math.max(240, Math.round(vh * scale));

      setBufferSize((prev) =>
        prev.w === w && prev.h === h ? prev : { w, h }
      );
      imageDataRef.current = null;
      lastRenderSigRef.current = "";
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Sync Redux camera transitions into the 60fps animation state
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
      s.flyToZoom = cameraState.isZoomed ? 1.45 : 1;
      s.targetZoom = s.flyToZoom;
    }
  }, [
    cameraState.lat,
    cameraState.lng,
    cameraState.isZoomed,
    cameraState.isTransitioning,
  ]);

  // Load local NASA Blue Marble texture once at native 2048x1024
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
      lastRenderSigRef.current = "";
      setTextureReady(true);
    };

    return () => {
      cancelled = true;
    };
  }, []);

  // Always-available mouse wheel / trackpad zoom
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const s = animStateRef.current;
      s.flyActive = false;
      const zoomScale = Math.max(1, s.targetZoom * 0.55);
      const delta = -e.deltaY * 0.0016 * zoomScale;
      s.targetZoom = clampZoom(s.targetZoom + delta);
      setZoomPct(Math.round(s.targetZoom * 100));
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
  }, []);

  // Unified 60fps loop: direct-resolution sphere projection (zero zoom pixelation, zero color-threshold distortion)
  useEffect(() => {
    let rafId = 0;
    const mountTime = performance.now();
    let prevTime = mountTime;
    const expandDuration = 760;

    const getGlobeGeometry = (w: number, h: number, s: typeof animStateRef.current) => {
      const isDesktop = w >= h * 1.15;
      const cx = w / 2;
      const cy = isDesktop ? h / 2 : h * 0.34;
      const baseR = (isDesktop ? Math.min(w * 0.34, h * 0.34) : Math.min(w, h) * 0.32);
      const r = Math.max(0.5, baseR * s.zoom * s.expandProgress);
      return { cx, cy, r };
    };

    const renderSphere = (
      centerLat: number,
      centerLng: number,
      cx: number,
      cy: number,
      radius: number,
      bufW: number,
      bufH: number
    ) => {
      const src = sourcePixelsRef.current;
      const canvas = sphereCanvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (!src || !canvas || !ctx) return;

      const sig = `${centerLat.toFixed(3)}|${centerLng.toFixed(3)}|${radius.toFixed(2)}|${bufW}x${bufH}`;
      if (sig === lastRenderSigRef.current) return;
      lastRenderSigRef.current = sig;

      if (
        !imageDataRef.current ||
        imageDataRef.current.width !== bufW ||
        imageDataRef.current.height !== bufH
      ) {
        imageDataRef.current = ctx.createImageData(bufW, bufH);
      }

      const imgData = imageDataRef.current;
      const out = imgData.data;
      out.fill(0);

      if (radius < 1) {
        ctx.putImageData(imgData, 0, 0);
        return;
      }

      const phi0 = centerLat * DEG_TO_RAD;
      const sinPhi0 = Math.sin(phi0);
      const cosPhi0 = Math.cos(phi0);
      const invR = 1 / radius;

      const minX = Math.max(0, Math.floor(cx - radius - 2));
      const maxX = Math.min(bufW - 1, Math.ceil(cx + radius + 2));
      const minY = Math.max(0, Math.floor(cy - radius - 2));
      const maxY = Math.min(bufH - 1, Math.ceil(cy + radius + 2));

      const srcWMinus1 = SRC_W - 1;
      const srcHMinus1 = SRC_H - 1;

      for (let py = minY; py <= maxY; py++) {
        const ny = (cy - (py + 0.5)) * invR;
        const ny2 = ny * ny;
        if (ny2 > 1.02) continue;

        const rowOffset = py * bufW;

        for (let px = minX; px <= maxX; px++) {
          const nx = (px + 0.5 - cx) * invR;
          const r2 = nx * nx + ny2;
          if (r2 > 1.008) continue;

          const r = Math.sqrt(r2);
          const distFromEdge = (1 - r) * radius;
          const edgeAlpha =
            distFromEdge >= 1 ? 1 : distFromEdge <= 0 ? 0 : distFromEdge;
          if (edgeAlpha <= 0) continue;

          const clampedR2 = r2 > 1 ? 1 : r2;
          const nz = Math.sqrt(1 - clampedR2);

          const sinPhi = ny * cosPhi0 + nz * sinPhi0;
          const clampedSin = sinPhi > 1 ? 1 : sinPhi < -1 ? -1 : sinPhi;
          const latDeg = Math.asin(clampedSin) * RAD_TO_DEG;
          const dLngDeg =
            Math.atan2(nx, nz * cosPhi0 - ny * sinPhi0) * RAD_TO_DEG;

          let lng = centerLng + dLngDeg;
          lng = (((lng + 180) % 360) + 360) % 360;
          const uFloat = (lng / 360) * SRC_W;
          const vFloat = ((90 - latDeg) / 180) * srcHMinus1;

          const u0 = Math.floor(uFloat) % SRC_W;
          const u1 = u0 === srcWMinus1 ? 0 : u0 + 1;
          const fx = uFloat - Math.floor(uFloat);
          const invFx = 1 - fx;

          const v0 =
            vFloat < 0
              ? 0
              : vFloat >= srcHMinus1
                ? srcHMinus1
                : Math.floor(vFloat);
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

          const baseR =
            src[i00] * w00 +
            src[i10] * w10 +
            src[i01] * w01 +
            src[i11] * w11;
          const baseG =
            src[i00 + 1] * w00 +
            src[i10 + 1] * w10 +
            src[i01 + 1] * w01 +
            src[i11 + 1] * w11;
          const baseB =
            src[i00 + 2] * w00 +
            src[i10 + 2] * w10 +
            src[i01 + 2] * w01 +
            src[i11 + 2] * w11;

          // Continuous, threshold-free planetary lighting (preserves polar ice & coastline transitions cleanly)
          const diffuse = Math.max(0, nx * SUN_X + ny * SUN_Y + nz * SUN_Z);
          const limb = Math.pow(nz, 0.3);
          const shade = (0.28 + 0.72 * diffuse) * (0.52 + 0.5 * limb);

          const outR = baseR * shade;
          const outG = baseG * shade;
          const outB = baseB * shade;

          const dst = (rowOffset + px) * 4;
          out[dst] = outR > 255 ? 255 : outR;
          out[dst + 1] = outG > 255 ? 255 : outG;
          out[dst + 2] = outB > 255 ? 255 : outB;
          out[dst + 3] = Math.round(edgeAlpha * 255);
        }
      }

      ctx.putImageData(imgData, 0, 0);
    };

    const syncSvgOverlay = (
      cx: number,
      cy: number,
      radius: number,
      s: typeof animStateRef.current
    ) => {
      if (atmosphereCircleRef.current) {
        atmosphereCircleRef.current.setAttribute("cx", cx.toFixed(1));
        atmosphereCircleRef.current.setAttribute("cy", cy.toFixed(1));
        atmosphereCircleRef.current.setAttribute("r", (radius * 1.13).toFixed(1));
      }
      if (rimCircleRef.current) {
        rimCircleRef.current.setAttribute("cx", cx.toFixed(1));
        rimCircleRef.current.setAttribute("cy", cy.toFixed(1));
        rimCircleRef.current.setAttribute("r", radius.toFixed(1));
      }
      if (horizonCircleRef.current) {
        horizonCircleRef.current.setAttribute("cx", cx.toFixed(1));
        horizonCircleRef.current.setAttribute("cy", cy.toFixed(1));
        horizonCircleRef.current.setAttribute("r", radius.toFixed(1));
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
          radius,
          cx,
          cy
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
    };

    const frame = (now: number) => {
      rafId = window.requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      const s = animStateRef.current;

      if (!s.hasExpanded) {
        const rawExpand = Math.min(1, (now - mountTime) / expandDuration);
        s.expandProgress = Math.max(0.001, easeOutCubic(rawExpand));
        if (rawExpand >= 1) {
          s.hasExpanded = true;
          s.expandProgress = 1;
        }
      }

      if (s.flyActive) {
        const rawFly = Math.min(1, (now - s.flyStartTime) / s.flyDuration);
        const t = easeInOutCubic(rawFly);
        s.lat = s.flyFromLat + (s.flyToLat - s.flyFromLat) * t;
        s.lng = normalizeLongitude(s.flyFromLng + s.flyDeltaLng * t);
        s.zoom = s.flyFromZoom + (s.flyToZoom - s.flyFromZoom) * t;
        s.targetZoom = s.zoom;

        if (rawFly >= 1) {
          s.flyActive = false;
          setZoomPct(Math.round(s.zoom * 100));
          if (s.isTransitioning) {
            s.isTransitioning = false;
            dispatch(finishCameraTransition());
          }
        }
      } else {
        if (Math.abs(s.targetZoom - s.zoom) > 0.001) {
          s.zoom += (s.targetZoom - s.zoom) * 0.18;
        } else {
          s.zoom = s.targetZoom;
        }

        if (s.hasExpanded && !s.isZoomed && !s.isDragging) {
          const rotSpeed = 5.2 / Math.max(1, s.zoom);
          s.lng = normalizeLongitude(s.lng + dt * rotSpeed);
        }
      }

      const { w, h } = bufferSizeRef.current;
      const { cx, cy, r } = getGlobeGeometry(w, h, s);
      renderSphere(s.lat, s.lng, cx, cy, r, w, h);
      syncSvgOverlay(cx, cy, r, s);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [dispatch]);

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
      const dragSensitivity = 0.32 / Math.max(1, s.zoom * 0.85);
      s.lng = normalizeLongitude(s.lng - dx * dragSensitivity);
      s.lat = clampLatitude(s.lat + dy * dragSensitivity);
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

  const handleTouchMove = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 2) {
      pinchDistRef.current = null;
      return;
    }
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const dist = Math.hypot(dx, dy);

    if (pinchDistRef.current !== null) {
      const delta = (dist - pinchDistRef.current) * 0.005;
      const s = animStateRef.current;
      s.flyActive = false;
      s.targetZoom = clampZoom(s.targetZoom + delta);
      setZoomPct(Math.round(s.targetZoom * 100));
    }
    pinchDistRef.current = dist;
  }, []);

  const handleTouchEnd = useCallback(() => {
    pinchDistRef.current = null;
  }, []);

  const adjustZoom = useCallback((delta: number) => {
    const s = animStateRef.current;
    s.flyActive = false;
    s.targetZoom = clampZoom(s.targetZoom + delta);
    setZoomPct(Math.round(s.targetZoom * 100));
  }, []);

  const resetZoom = useCallback(() => {
    const s = animStateRef.current;
    s.flyActive = false;
    s.targetZoom = 1;
    setZoomPct(100);
    if (cameraState.isZoomed) {
      dispatch(backToOrbit());
    }
  }, [cameraState.isZoomed, dispatch]);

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

  // Instant SVG base shown only during the ~10ms before Blue Marble decodes
  const isDesktop = bufferSize.w >= bufferSize.h * 1.15;
  const initCx = bufferSize.w / 2;
  const initCy = isDesktop ? bufferSize.h / 2 : bufferSize.h * 0.34;
  const initR = isDesktop
    ? Math.min(bufferSize.w * 0.34, bufferSize.h * 0.34)
    : Math.min(bufferSize.w, bufferSize.h) * 0.32;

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
              initR,
              initCx,
              initCy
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

  return (
    <div
      ref={viewportRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={[
        "relative h-full w-full touch-none select-none overflow-hidden",
        isDragging ? "cursor-grabbing" : "cursor-grab",
      ].join(" ")}
    >
      {/* Full-screen direct-resolution Blue Marble Earth canvas */}
      <canvas
        ref={sphereCanvasRef}
        width={bufferSize.w}
        height={bufferSize.h}
        style={{ opacity: textureReady ? 1 : 0 }}
        className="pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-200"
      />

      {/* Full-screen SVG Overlay: Atmosphere Halo + Fresnel Rim + Pins */}
      <svg
        ref={svgOverlayRef}
        viewBox={`0 0 ${bufferSize.w} ${bufferSize.h}`}
        preserveAspectRatio="none"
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
          <radialGradient id="wv-atmosphere" cx="50%" cy="50%" r="50%">
            <stop offset="72%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="88%" stopColor="#0ea5e9" stopOpacity="0.26" />
            <stop offset="95%" stopColor="#67e8f9" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="wv-rim" cx="50%" cy="50%" r="50%">
            <stop offset="88%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="97%" stopColor="#67e8f9" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.48" />
          </radialGradient>
          <clipPath id="wv-earth-clip">
            <circle cx={initCx} cy={initCy} r={initR} />
          </clipPath>
        </defs>

        <circle
          ref={atmosphereCircleRef}
          cx={initCx}
          cy={initCy}
          r={initR * 1.13}
          fill="url(#wv-atmosphere)"
          className="pointer-events-none"
        />

        {fallbackSvgShapes ? (
          <g clipPath="url(#wv-earth-clip)">
            <circle cx={initCx} cy={initCy} r={initR} fill="url(#wv-ocean)" />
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

        <circle
          ref={rimCircleRef}
          cx={initCx}
          cy={initCy}
          r={initR}
          fill="url(#wv-rim)"
          className="pointer-events-none"
        />
        <circle
          ref={horizonCircleRef}
          cx={initCx}
          cy={initCy}
          r={initR}
          fill="none"
          stroke="rgba(125, 211, 252, 0.45)"
          strokeWidth="0.9"
          className="pointer-events-none"
        />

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
                  r={isSelected ? 11 : 7}
                  fill={pinColor}
                  opacity={isSelected ? 0.32 : 0.2}
                >
                  <animate
                    attributeName="r"
                    values={isSelected ? "6;14;6" : "4;9;4"}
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
                  r={isSelected ? 4.2 : 3.2}
                  fill={pinColor}
                  stroke="#f8fafc"
                  strokeWidth="1.1"
                />
              </g>
            );
          })}
        </g>
      </svg>

      {/* Floating Bottom-Center Zoom Controls */}
      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto absolute bottom-5 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-full border border-cyan-300/25 bg-slate-950/75 p-1 backdrop-blur-md"
      >
        <button
          type="button"
          onClick={() => adjustZoom(-0.25)}
          aria-label="Zoom out"
          title="Zoom out"
          className="flex h-7 w-7 items-center justify-center rounded-full text-slate-200 transition hover:bg-white/10 hover:text-white"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className="min-w-[42px] text-center font-mono text-[11px] text-cyan-200">
          {zoomPct}%
        </span>
        <button
          type="button"
          onClick={() => adjustZoom(0.25)}
          aria-label="Zoom in"
          title="Zoom in"
          className="flex h-7 w-7 items-center justify-center rounded-full text-slate-200 transition hover:bg-white/10 hover:text-white"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        {zoomPct !== 100 || cameraState.isZoomed ? (
          <button
            type="button"
            onClick={resetZoom}
            aria-label="Reset Earth zoom"
            title="Reset zoom"
            className="flex h-7 w-7 items-center justify-center rounded-full text-cyan-300 transition hover:bg-cyan-500/20"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      <AnimatePresence>
        {hoveredPin ? (
          <motion.div
            key={hoveredPin.id}
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.96 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="pointer-events-none absolute bottom-16 left-1/2 z-30 -translate-x-1/2 rounded-xl border border-cyan-300/35 bg-slate-950/90 px-3.5 py-2 text-center shadow-xl backdrop-blur-md"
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
