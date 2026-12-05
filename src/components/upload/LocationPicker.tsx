"use client";

import { useState } from "react";
import { Compass, Loader2, MapPin, Search } from "lucide-react";
import type { GeographyType } from "@/db/schema";
import { GEOGRAPHY_LIST } from "@/lib/geography";

export interface SelectedLocationFormState {
  locationId?: string | null;
  name: string;
  country: string;
  geographyType: GeographyType;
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

  const searchPlace = async () => {
    const trimmed = query.trim();
    if (!trimmed) return;

    setIsSearching(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(
          trimmed
        )}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as NominatimResult[];
      setResults(data);
    } catch {
      // Silently ignore network errors during geocoding lookup
    } finally {
      setIsSearching(false);
    }
  };

  const reverseGeocode = async (lat: number, lng: number) => {
    setIsReversing(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${lat}&lon=${lng}`
      );
      if (!res.ok) return;
      const data = (await res.json()) as NominatimResult;
      const country = data.address?.country || value.country;
      const derivedName =
        data.address?.peak ||
        data.address?.city ||
        data.address?.town ||
        data.address?.village ||
        data.address?.state ||
        data.display_name?.split(",")[0] ||
        value.name;

      onChange({
        ...value,
        locationId: null,
        latitude: Number(lat.toFixed(5)),
        longitude: Number(lng.toFixed(5)),
        name: derivedName || value.name,
        country: country || value.country,
      });
    } catch {
      onChange({
        ...value,
        locationId: null,
        latitude: Number(lat.toFixed(5)),
        longitude: Number(lng.toFixed(5)),
      });
    } finally {
      setIsReversing(false);
    }
  };

  const handleSelectSuggestion = (item: NominatimResult) => {
    const lat = Number.parseFloat(item.lat);
    const lng = Number.parseFloat(item.lon);
    const shortName = item.display_name.split(",")[0]?.trim() || item.display_name;
    const country = item.address?.country || value.country || "Unknown";

    onChange({
      ...value,
      locationId: null,
      name: shortName,
      country,
      latitude: Number(lat.toFixed(5)),
      longitude: Number(lng.toFixed(5)),
    });
    setResults([]);
    setQuery(item.display_name);
  };

  const handleMapClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xRatio = (e.clientX - rect.left) / rect.width;
    const yRatio = (e.clientY - rect.top) / rect.height;

    const lng = xRatio * 360 - 180;
    const lat = 90 - yRatio * 180;

    onChange({
      ...value,
      locationId: null,
      latitude: Number(lat.toFixed(5)),
      longitude: Number(lng.toFixed(5)),
    });
    void reverseGeocode(lat, lng);
  };

  const pinX = ((value.longitude + 180) / 360) * 100;
  const pinY = ((90 - value.latitude) / 180) * 100;

  return (
    <div className="space-y-4">
      {/* Nominatim Search Bar */}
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
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void searchPlace();
                }
              }}
              placeholder="e.g., Mount Fitz Roy, Zermatt, Reynisfjara..."
              className="w-full rounded-xl border border-white/15 bg-slate-900/70 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => void searchPlace()}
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

        {results.length > 0 ? (
          <div className="mt-2 max-h-44 overflow-y-auto rounded-xl border border-cyan-300/25 bg-slate-950/95 p-1 shadow-xl">
            {results.map((item) => (
              <button
                key={item.place_id}
                type="button"
                onClick={() => handleSelectSuggestion(item)}
                className="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-left text-xs text-slate-200 transition hover:bg-cyan-500/15"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-cyan-300" />
                <span className="line-clamp-2">{item.display_name}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Interactive Coordinate Mini-Map */}
      <div>
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <span className="font-medium text-slate-300">
            Interactive Coordinate Pin (Click anywhere on grid)
          </span>
          {isReversing ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-cyan-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              Resolving place...
            </span>
          ) : (
            <span className="font-mono text-[11px] text-cyan-300">
              {value.latitude.toFixed(3)}°, {value.longitude.toFixed(3)}°
            </span>
          )}
        </div>

        <div className="relative overflow-hidden rounded-xl border border-cyan-300/20 bg-[radial-gradient(circle_at_center,rgba(14,165,233,0.16),rgba(2,6,23,0.95))]">
          <svg
            viewBox="0 0 360 180"
            onClick={handleMapClick}
            className="h-44 w-full cursor-crosshair select-none"
          >
            {/* Graticule grid */}
            {[-60, -30, 0, 30, 60].map((latLine) => (
              <line
                key={`lat-${latLine}`}
                x1={0}
                y1={90 - latLine}
                x2={360}
                y2={90 - latLine}
                stroke={
                  latLine === 0
                    ? "rgba(56,189,248,0.3)"
                    : "rgba(148,163,184,0.12)"
                }
                strokeDasharray={latLine === 0 ? undefined : "2 3"}
                strokeWidth={0.6}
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
                    ? "rgba(56,189,248,0.3)"
                    : "rgba(148,163,184,0.12)"
                }
                strokeDasharray={lngLine === 0 ? undefined : "2 3"}
                strokeWidth={0.6}
              />
            ))}

            {/* Simplified continent silhouettes for spatial context */}
            <g fill="rgba(56,189,248,0.14)" stroke="rgba(103,232,249,0.28)" strokeWidth="0.6">
              {/* North America */}
              <path d="M35,28 L95,22 L115,48 L92,72 L70,82 L50,62 Z" />
              {/* South America */}
              <path d="M98,92 L126,98 L132,126 L114,158 L98,136 Z" />
              {/* Europe */}
              <path d="M168,26 L215,24 L222,46 L172,52 Z" />
              {/* Africa */}
              <path d="M168,58 L215,58 L226,95 L202,132 L182,115 L165,80 Z" />
              {/* Asia */}
              <path d="M218,22 L318,28 L325,68 L285,88 L235,76 L220,52 Z" />
              {/* Australia */}
              <path d="M286,110 L328,112 L330,138 L292,140 Z" />
            </g>
          </svg>

          {/* Pulsing Target Marker */}
          <div
            style={{ left: `${pinX}%`, top: `${pinY}%` }}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
          >
            <span className="absolute -inset-3 animate-ping rounded-full bg-cyan-400/35" />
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
    </div>
  );
}
