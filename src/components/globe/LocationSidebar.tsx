"use client";

import { memo, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useVirtualizer } from "@tanstack/react-virtual";
import { motion } from "framer-motion";
import {
  Camera,
  ChevronDown,
  Globe2,
  Lock,
  MapPin,
  Plus,
  User,
  Users,
} from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectLocation, setGroupByMode } from "@/store/globeSlice";
import { GEOGRAPHY_LIST, getGeographyMeta } from "@/lib/geography";
import { flattenLocationRows, groupLocations } from "@/lib/location-groups";

export const LocationSidebar = memo(function LocationSidebar() {
  const dispatch = useAppDispatch();
  const { locations, selectedLocationId, groupByMode, authState } =
    useAppSelector((state) => state.globe);

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {}
  );
  const scrollParentRef = useRef<HTMLDivElement | null>(null);

  const groups = useMemo(
    () => groupLocations(locations, groupByMode),
    [locations, groupByMode]
  );

  const activeGroupKey = useMemo(() => {
    if (selectedLocationId) {
      const activeLoc = locations.find((l) => l.id === selectedLocationId);
      if (activeLoc) {
        return groupByMode === "geography"
          ? activeLoc.geographyType
          : activeLoc.country;
      }
    }
    return groups[0]?.key ?? null;
  }, [selectedLocationId, locations, groupByMode, groups]);

  const virtualRows = useMemo(
    () => flattenLocationRows(groups, expandedGroups, activeGroupKey),
    [groups, expandedGroups, activeGroupKey]
  );

  const rowVirtualizer = useVirtualizer({
    count: virtualRows.length,
    getScrollElement: () => scrollParentRef.current,
    estimateSize: (index) =>
      virtualRows[index]?.kind === "header" ? 46 : 60,
    overscan: 6,
    getItemKey: (index) => virtualRows[index]?.id ?? index,
  });

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? key === activeGroupKey),
    }));
  };

  return (
    <GlassPanel
      glow
      className="flex h-full max-h-[520px] w-full flex-col overflow-hidden p-4 lg:max-h-full"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3">
        <Link href="/" className="group flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300 shadow-[0_0_20px_rgba(56,189,248,0.25)] transition group-hover:scale-105">
            <Globe2 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-white">
              WanderVault
            </h1>
            <p className="text-[10px] tracking-wider text-cyan-300/70 uppercase">
              Global Media Archive
            </p>
          </div>
        </Link>

        <Link
          href={authState.user ? "/profile" : "/login"}
          title={
            authState.user
              ? `Profile: ${authState.user.username}`
              : "Sign in to WanderVault"
          }
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 transition hover:border-cyan-300/40 hover:bg-cyan-400/10 hover:text-cyan-200"
        >
          {authState.user?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={authState.user.avatarUrl}
              alt={authState.user.username}
              className="h-full w-full rounded-xl object-cover"
            />
          ) : (
            <User className="h-4 w-4" />
          )}
        </Link>
      </div>

      {/* Primary Upload & Family CTAs */}
      <div className="mb-4 grid grid-cols-[1fr_auto] gap-2">
        <Link
          href="/upload"
          className="flex items-center justify-center gap-2 rounded-xl border border-cyan-300/30 bg-gradient-to-r from-cyan-500/20 via-sky-500/20 to-indigo-500/20 px-3 py-2.5 text-sm font-semibold text-cyan-50 shadow-[0_6px_24px_rgba(14,165,233,0.18)] transition hover:border-cyan-300/60 hover:from-cyan-500/30 hover:to-indigo-500/30"
        >
          <Plus className="h-4 w-4 text-cyan-300" />
          <span>Upload</span>
        </Link>
        <Link
          href="/family"
          title="Family Members & Admin"
          className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-300/45 hover:bg-cyan-500/15 hover:text-white"
        >
          <Users className="h-4 w-4 text-cyan-300" />
          <span>Family</span>
        </Link>
      </div>

      {/* Group Mode Toggle */}
      <div className="mb-3 rounded-xl border border-white/10 bg-slate-900/60 p-2">
        <div className="mb-1.5 flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold tracking-wider text-cyan-200/80 uppercase">
            {groupByMode === "geography" ? "By Geography" : "By Country"}
          </span>
          <button
            type="button"
            onClick={() =>
              dispatch(
                setGroupByMode(
                  groupByMode === "geography" ? "country" : "geography"
                )
              )
            }
            aria-label="Toggle grouping mode"
            className="relative inline-flex h-5 w-10 items-center rounded-full border border-cyan-300/30 bg-slate-800 p-0.5 transition"
          >
            <span
              className={[
                "h-3.5 w-3.5 rounded-full bg-cyan-300 shadow-[0_0_10px_rgba(103,232,249,0.8)] transition-transform",
                groupByMode === "geography" ? "translate-x-5" : "translate-x-0",
              ].join(" ")}
            />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 text-xs">
          <button
            type="button"
            onClick={() => dispatch(setGroupByMode("country"))}
            className={[
              "rounded-lg py-1.5 font-medium transition",
              groupByMode === "country"
                ? "bg-cyan-400/20 text-cyan-100 ring-1 ring-cyan-400/40"
                : "text-slate-400 hover:text-slate-200",
            ].join(" ")}
          >
            By Country
          </button>
          <button
            type="button"
            onClick={() => dispatch(setGroupByMode("geography"))}
            className={[
              "rounded-lg py-1.5 font-medium transition",
              groupByMode === "geography"
                ? "bg-cyan-400/20 text-cyan-100 ring-1 ring-cyan-400/40"
                : "text-slate-400 hover:text-slate-200",
            ].join(" ")}
          >
            By Geography
          </button>
        </div>
      </div>

      {/* Virtualized Accordion List / Empty Placeholders */}
      <div
        ref={scrollParentRef}
        className="custom-scrollbar flex-1 overflow-y-auto pr-1"
      >
        {groups.length === 0 ? (
          <div className="space-y-3 py-1">
            <div className="rounded-xl border border-dashed border-cyan-300/25 bg-slate-900/50 p-4 text-center">
              <div className="mx-auto mb-2.5 flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-500/10 text-cyan-300">
                <Camera className="h-5 w-5" />
              </div>
              <p className="text-xs font-semibold text-slate-100">
                No pinned photos yet
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                Upload travel photos or videos to drop glowing pins onto the
                globe.
              </p>
              <Link
                href="/upload"
                className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-cyan-300/35 bg-cyan-400/15 px-3.5 py-1.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-400/25"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Photo</span>
              </Link>
            </div>

            <div className="space-y-1.5 opacity-60">
              {GEOGRAPHY_LIST.slice(0, 4).map((geo) => (
                <div
                  key={geo.value}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-slate-900/40 px-3 py-2.5 text-xs text-slate-300"
                >
                  <span className="flex items-center gap-2">
                    <span>{geo.emoji}</span>
                    <span>{geo.pluralLabel}</span>
                  </span>
                  <span className="rounded-full bg-white/5 px-2 py-0.5 text-[10px] text-slate-400">
                    0
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: "100%",
              position: "relative",
            }}
          >
            {rowVirtualizer.getVirtualItems().map((virtualItem) => {
              const row = virtualRows[virtualItem.index];
              if (!row) return null;

              return (
                <div
                  key={virtualItem.key}
                  data-index={virtualItem.index}
                  ref={rowVirtualizer.measureElement}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${virtualItem.start}px)`,
                  }}
                  className="pb-1.5"
                >
                  {row.kind === "header" ? (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.985 }}
                      onClick={() => toggleGroup(row.groupKey)}
                      className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-slate-900/65 px-3 py-2.5 text-left transition hover:bg-white/5"
                    >
                      <span className="flex items-center gap-2 text-xs font-semibold text-slate-100">
                        <span aria-hidden="true">{row.emoji}</span>
                        <span>{row.label}</span>
                        <span className="text-slate-400">({row.count})</span>
                      </span>
                      <motion.span
                        animate={{ rotate: row.isOpen ? 180 : 0 }}
                        transition={{ duration: 0.2 }}
                        className="inline-flex"
                      >
                        <ChevronDown className="h-4 w-4 text-slate-400" />
                      </motion.span>
                    </motion.button>
                  ) : (
                    (() => {
                      const loc = row.location;
                      const isSelected = loc.id === selectedLocationId;
                      const geoMeta = getGeographyMeta(loc.geographyType);

                      return (
                        <motion.button
                          type="button"
                          whileHover={{ x: 2 }}
                          whileTap={{ scale: 0.985 }}
                          onClick={() =>
                            dispatch(
                              selectLocation({
                                locationId: loc.id,
                                lat: loc.latitude,
                                lng: loc.longitude,
                              })
                            )
                          }
                          className={[
                            "flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition",
                            isSelected
                              ? "border border-cyan-300/40 bg-cyan-500/15 shadow-[0_0_16px_rgba(56,189,248,0.18)]"
                              : "border border-white/5 bg-slate-900/35 hover:border-white/15 hover:bg-white/5",
                          ].join(" ")}
                        >
                          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10 bg-slate-800/80">
                            {loc.previewUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={loc.previewUrl}
                                alt={loc.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <MapPin className="h-4 w-4 text-cyan-300/70" />
                            )}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <p className="truncate text-xs font-semibold text-slate-100">
                                {loc.name}
                              </p>
                              {loc.visibility === "private" ? (
                                <Lock
                                  aria-label="Private pin"
                                  className="h-3 w-3 shrink-0 text-amber-300/85"
                                />
                              ) : (
                                <Users
                                  aria-label="Family pin"
                                  className="h-3 w-3 shrink-0 text-cyan-300/75"
                                />
                              )}
                            </div>
                            <p className="truncate text-[11px] text-slate-400">
                              {groupByMode === "geography"
                                ? loc.country
                                : `${geoMeta.emoji} ${geoMeta.label}`}
                            </p>
                          </div>

                          <span className="rounded-md border border-white/10 bg-slate-800/80 px-2 py-0.5 text-[11px] font-medium text-cyan-200">
                            {loc.mediaCount}
                          </span>
                        </motion.button>
                      );
                    })()
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </GlassPanel>
  );
});
