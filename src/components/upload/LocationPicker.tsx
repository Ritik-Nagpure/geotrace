"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Compass, Loader2, Lock, MapPin, Search, Users } from "lucide-react";
import type { GeographyType, PinVisibility } from "@/db/schema";
import { GEOGRAPHY_LIST } from "@/lib/geography";

export interface SelectedLocationFormState {
  locationId?: string | null;
  name: string;
  country: string;
  geographyType: GeographyType;
  visibility: PinVisibility;
  latitude: number;
  longitude: number;
}

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
  address?: {
    country?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    peak?: string;
    natural?: string;
  };
}

interface LocationPickerProps {
  value: SelectedLocationFormState;
  onChange: (next: SelectedLocationFormState) => void;
}

export function LocationPicker({ value, onChange }: LocationPickerProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NominatimResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [isReversing, setIsReversing] = useState(false);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);
  const [hoverCoords, setHoverCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  const skipNextDebounceRef = useRef(false);
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const applySuggestion = useCallback(
    (item: NominatimResult, closeDropdown: boolean) => {
      const lat = Number.parseFloat(item.lat);
      const lng = Number.parseFloat(item.lon);
      if (Number.isNaN(lat) || Number.isNaN(lng)) return;

      const shortName =
        item.address?.peak ||
        item.address?.city ||
        item.address?.town ||
        item.address?.village ||
        item.display_name.split(",")[0]?.trim() ||
        item.display_name;
      const country =
        item.address?.country || valueRef.current.country || "Unknown";

      onChange({
        ...valueRef.current,
        locationId: null,
        name: shortName,
        country,
        latitude: Number(lat.toFixed(5)),
        longitude: Number(lng.toFixed(5)),
      });

      if (closeDropdown) {
        skipNextDebounceRef.current = true;
        setQuery(item.display_name);
        setResults([]);
      }
      setSearchNotice(null);
    },
    [onChange]
  );

  const searchPlace = useCallback(
    async (rawQuery: string, autoPickFirst: boolean) => {
      const trimmed = rawQuery.trim();
      if (trimmed.length < 2) {
        setResults([]);
        setSearchNotice(null);
        return;
      }

      setIsSearching(true);
      setSearchNotice(null);
      try {
        const res = await fetch(
          `/api/geocode?q=${encodeURIComponent(trimmed)}`
        );
        if (!res.ok) {
          setSearchNotice("Location search unavailable right now.");
          return;
        }
        const data = (await res.json()) as NominatimResult[];
        setResults(data);

        if (data.length === 0) {
          setSearchNotice(
            "No matching place found. Try a broader name or click directly on the world map."
          );
          return;
        }

        if (autoPickFirst) {
          applySuggestion(data[0], false);
        }
      } catch {
        setSearchNotice("Network error while searching location.");
      } finally {
        setIsSearching(false);
      }
    },
    [applySuggestion]
  );

  // Debounced search as user types
  useEffect(() => {
    if (skipNextDebounceRef.current) {
      skipNextDebounceRef.current = false;
      return;
    }
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      return;
    }

    const timer = window.setTimeout(() => {
      void searchPlace(trimmed, false);
    }, 400);

    return () => window.clearTimeout(timer);
  }, [query, searchPlace]);

  const reverseGeocode = async (lat: number, lng: number) => {
    setIsReversing(true);
    try {
      const res = await fetch(
        `/api/geocode?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(
          lng
        )}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as NominatimResult;
      const country = data.address?.country || valueRef.current.country;
      const derivedName =
        data.address?.peak ||
        data.address?.city ||
        data.address?.town ||
        data.address?.village ||
        data.address?.state ||
        data.display_name?.split(",")[0] ||
        valueRef.current.name;

      onChange({
        ...valueRef.current,
        locationId: null,
        latitude: Number(lat.toFixed(5)),
        longitude: Number(lng.toFixed(5)),
        name: derivedName || valueRef.current.name,
        country: country || valueRef.current.country,
      });
    } catch {
      // Keep clicked coordinates if reverse geocode fails
    } finally {
      setIsReversing(false);
    }
  };

  const getCoordsFromMouse = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const yRatio = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    return {
      lng: xRatio * 360 - 180,
      lat: 90 - yRatio * 180,
    };
  };

  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const { lat, lng } = getCoordsFromMouse(e);
    onChange({
      ...value,
      locationId: null,
      latitude: Number(lat.toFixed(5)),
      longitude: Number(lng.toFixed(5)),
    });
    void reverseGeocode(lat, lng);
  };

  const pinX = Math.max(0, Math.min(100, ((value.longitude + 180) / 360) * 100));
  const pinY = Math.max(0, Math.min(100, ((90 - value.latitude) / 180) * 100));

  return (
    <div className="space-y-4">
      {/* OpenStreetMap Search Bar */}
      <div>
        <label className="mb-1.5 block text-xs font-medium text-slate-300">
          Search Location (OpenStreetMap)
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                const next = e.target.value;
                setQuery(next);
                if (next.trim().length < 3) {
                  setResults([]);
                  setSearchNotice(null);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void searchPlace(query, true);
                }
              }}
              placeholder="e.g., Shimla, Mount Fitz Roy, Zermatt..."
              className="w-full rounded-xl border border-white/15 bg-slate-900/70 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void searchPlace(query, true)}
            disabled={isSearching}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300/30 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/25 disabled:opacity-60"
          >
            {isSearching ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              "Search"
            )}
          </button>
        </div>

        {searchNotice ? (
          <p className="mt-1.5 text-xs text-amber-300/90">{searchNotice}</p>
        ) : null}

        {results.length > 0 ? (
          <div className="mt-2 max-h-48 overflow-y-auto rounded-xl border border-cyan-300/25 bg-slate-950/95 p-1 shadow-xl">
            {results.map((item) => (
              <button
                key={item.place_id}
                type="button"
                onClick={() => applySuggestion(item, true)}
                className="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-200 transition hover:bg-cyan-500/15"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300" />
                <span className="line-clamp-2">{item.display_name}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Real Equirectangular NASA Blue Marble Interactive Map (exact 2:1 aspect ratio) */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium text-slate-300">
            Interactive World Map (Click anywhere to pin)
          </span>
          {isReversing ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-cyan-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              Resolving place...
            </span>
          ) : (
            <span className="font-mono text-[11px] text-cyan-300">
              {hoverCoords
                ? `${hoverCoords.lat.toFixed(2)}°, ${hoverCoords.lng.toFixed(2)}°`
                : `${value.latitude.toFixed(3)}°, ${value.longitude.toFixed(3)}°`}
            </span>
          )}
        </div>

        <div
          onClick={handleMapClick}
          onMouseMove={(e) => setHoverCoords(getCoordsFromMouse(e))}
          onMouseLeave={() => setHoverCoords(null)}
          className="relative aspect-[2/1] w-full cursor-crosshair overflow-hidden rounded-xl border border-cyan-300/25 bg-[#031224] select-none"
        >
          {/* Real NASA Blue Marble Equirectangular World Texture (1:1 coordinate match) */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/textures/earth-blue-marble.jpg"
            alt="Interactive world coordinate map"
            draggable={false}
            className="pointer-events-none h-full w-full object-fill brightness-110 contrast-105"
          />

          {/* Subtle Lat/Lng Reference Grid */}
          <svg
            viewBox="0 0 360 180"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
          >
            {[-60, -30, 0, 30, 60].map((latLine) => (
              <line
                key={`lat-${latLine}`}
                x1={0}
                y1={90 - latLine}
                x2={360}
                y2={90 - latLine}
                stroke={
                  latLine === 0
                    ? "rgba(103,232,249,0.38)"
                    : "rgba(148,163,184,0.16)"
                }
                strokeDasharray={latLine === 0 ? undefined : "2 3"}
                strokeWidth={0.5}
              />
            ))}
            {[-120, -60, 0, 60, 120].map((lngLine) => (
              <line
                key={`lng-${lngLine}`}
                x1={lngLine + 180}
                y1={0}
                x2={lngLine + 180}
                y2={180}
                stroke={
                  lngLine === 0
                    ? "rgba(103,232,249,0.38)"
                    : "rgba(148,163,184,0.16)"
                }
                strokeDasharray={lngLine === 0 ? undefined : "2 3"}
                strokeWidth={0.5}
              />
            ))}
          </svg>

          {/* Pulsing Target Marker */}
          <div
            style={{ left: `${pinX}%`, top: `${pinY}%` }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
          >
            <span className="absolute -inset-3 animate-ping rounded-full bg-cyan-400/40" />
            <span className="relative flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-cyan-400 shadow-[0_0_16px_rgba(34,211,238,0.95)]">
              <span className="h-1.5 w-1.5 rounded-full bg-slate-950" />
            </span>
          </div>
        </div>
      </div>

      {/* Location Fields */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">
            Location Name
          </label>
          <input
            type="text"
            value={value.name}
            onChange={(e) =>
              onChange({ ...value, locationId: null, name: e.target.value })
            }
            placeholder="Mount Fitz Roy"
            required
            className="w-full rounded-xl border border-white/15 bg-slate-900/70 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">
            Country
          </label>
          <input
            type="text"
            value={value.country}
            onChange={(e) =>
              onChange({ ...value, locationId: null, country: e.target.value })
            }
            placeholder="Argentina"
            required
            className="w-full rounded-xl border border-white/15 bg-slate-900/70 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">
            Latitude
          </label>
          <div className="relative">
            <Compass className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="number"
              step="any"
              min={-90}
              max={90}
              value={value.latitude}
              onChange={(e) =>
                onChange({
                  ...value,
                  locationId: null,
                  latitude: Number.parseFloat(e.target.value) || 0,
                })
              }
              required
              className="w-full rounded-xl border border-white/15 bg-slate-900/70 py-2 pl-8 pr-3 font-mono text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">
            Longitude
          </label>
          <div className="relative">
            <Compass className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="number"
              step="any"
              min={-180}
              max={180}
              value={value.longitude}
              onChange={(e) =>
                onChange({
                  ...value,
                  locationId: null,
                  longitude: Number.parseFloat(e.target.value) || 0,
                })
              }
              required
              className="w-full rounded-xl border border-white/15 bg-slate-900/70 py-2 pl-8 pr-3 font-mono text-sm text-white focus:border-cyan-400/60 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Geography / Terrain Selector */}
      <div>
        <label className="mb-1.5 block text-xs font-medium text-slate-300">
          Geography / Terrain
        </label>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {GEOGRAPHY_LIST.map((geo) => {
            const active = value.geographyType === geo.value;
            return (
              <button
                key={geo.value}
                type="button"
                onClick={() =>
                  onChange({ ...value, geographyType: geo.value })
                }
                className={[
                  "flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-medium transition",
                  active
                    ? "border-cyan-300/60 bg-cyan-500/20 text-white shadow-[0_0_15px_rgba(56,189,248,0.22)]"
                    : "border-white/10 bg-slate-900/60 text-slate-400 hover:border-white/25 hover:text-slate-200",
                ].join(" ")}
              >
                <span className="text-base">{geo.emoji}</span>
                <span className="text-[11px]">{geo.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pin Visibility Selector: Private vs Family */}
      <div>
        <label className="mb-1.5 block text-xs font-medium text-slate-300">
          Pin Visibility
        </label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => onChange({ ...value, visibility: "family" })}
            className={[
              "flex items-center gap-3 rounded-xl border p-3 text-left transition",
              value.visibility === "family"
                ? "border-cyan-300/60 bg-cyan-500/15 text-white shadow-[0_0_15px_rgba(56,189,248,0.2)]"
                : "border-white/10 bg-slate-900/60 text-slate-400 hover:border-white/25 hover:text-slate-200",
            ].join(" ")}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-300">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold">Family</p>
              <p className="text-[11px] text-slate-400">
                Shared with all members in your family
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...value, visibility: "private" })}
            className={[
              "flex items-center gap-3 rounded-xl border p-3 text-left transition",
              value.visibility === "private"
                ? "border-amber-300/60 bg-amber-500/15 text-white shadow-[0_0_15px_rgba(251,191,36,0.18)]"
                : "border-white/10 bg-slate-900/60 text-slate-400 hover:border-white/25 hover:text-slate-200",
            ].join(" ")}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/15 text-amber-300">
              <Lock className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-semibold">Private</p>
              <p className="text-[11px] text-slate-400">
                Visible only to you (hidden from family)
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
