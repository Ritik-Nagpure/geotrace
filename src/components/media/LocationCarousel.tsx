"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Film,
  Plus,
  User,
} from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { LocationBadge } from "@/components/ui/LocationBadge";
import { MediaCardPlaceholder } from "@/components/ui/MediaCard";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  backToOrbit,
  setMediaIndex,
  setMediaTab,
} from "@/store/globeSlice";

export function LocationCarousel() {
  const dispatch = useAppDispatch();
  const { locations, selectedLocationId, mediaModal } = useAppSelector(
    (state) => state.globe
  );

  const location = locations.find((loc) => loc.id === selectedLocationId);
  if (!location) return null;

  const photos = location.media.filter((m) => m.type === "photo");
  const videos = location.media.filter((m) => m.type === "video");

  const activeItems = mediaModal.activeTab === "photo" ? photos : videos;
  const safeIndex =
    activeItems.length > 0
      ? Math.min(mediaModal.activeIndex, activeItems.length - 1)
      : 0;
  const currentItem = activeItems[safeIndex] ?? null;

  const uploadLocationHref = `/upload?locationId=${encodeURIComponent(location.id)}`;

  const handlePrev = () => {
    if (activeItems.length === 0) return;
    const nextIdx = (safeIndex - 1 + activeItems.length) % activeItems.length;
    dispatch(setMediaIndex(nextIdx));
  };

  const handleNext = () => {
    if (activeItems.length === 0) return;
    const nextIdx = (safeIndex + 1) % activeItems.length;
    dispatch(setMediaIndex(nextIdx));
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 18, scale: 0.96 }}
      transition={{ duration: 0.32, ease: "easeOut" }}
      className="w-full max-w-[440px]"
    >
      <GlassPanel glow className="overflow-hidden p-4 sm:p-5">
        {/* Top bar: Back to Orbit + Coordinates */}
        <div className="flex items-center justify-between gap-2 pb-3">
          <button
            type="button"
            onClick={() => dispatch(backToOrbit())}
            className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-semibold text-cyan-100 transition hover:border-cyan-300/60 hover:bg-cyan-500/20"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Orbit</span>
          </button>

          <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-slate-900/70 px-2.5 py-1 font-mono text-[11px] text-slate-300">
            <Compass className="h-3 w-3 text-cyan-300" />
            {location.latitude.toFixed(2)}, {location.longitude.toFixed(2)}
          </span>
        </div>

        {/* Location Header */}
        <div className="mb-4">
          <h2 className="text-lg font-bold tracking-tight text-white">
            {location.name}
          </h2>
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
            <LocationBadge
              geographyType={location.geographyType}
              country={location.country}
            />
            <Link
              href={uploadLocationHref}
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-cyan-200 transition hover:border-cyan-300/40 hover:bg-cyan-400/15"
            >
              <Plus className="h-3 w-3" />
              <span>Add Media</span>
            </Link>
          </div>
        </div>

        {/* Dedicated Photos / Videos Tabs */}
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-1">
          <button
            type="button"
            onClick={() => dispatch(setMediaTab("photo"))}
            className={[
              "flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition",
              mediaModal.activeTab === "photo"
                ? "bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/40"
                : "text-slate-400 hover:text-slate-200",
            ].join(" ")}
          >
            <Camera className="h-3.5 w-3.5" />
            <span>Photos ({photos.length})</span>
          </button>
          <button
            type="button"
            onClick={() => dispatch(setMediaTab("video"))}
            className={[
              "flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-semibold transition",
              mediaModal.activeTab === "video"
                ? "bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/40"
                : "text-slate-400 hover:text-slate-200",
            ].join(" ")}
          >
            <Film className="h-3.5 w-3.5" />
            <span>Videos ({videos.length})</span>
          </button>
        </div>

        {/* Active Carousel Body */}
        {!currentItem ? (
          <MediaCardPlaceholder
            variant={mediaModal.activeTab}
            title={
              mediaModal.activeTab === "photo"
                ? "No photos at this pin yet"
                : "No videos at this pin yet"
            }
            subtitle={`Be the first to upload a ${mediaModal.activeTab} from ${location.name}.`}
            uploadHref={uploadLocationHref}
            ctaLabel={
              mediaModal.activeTab === "photo" ? "Add Photo" : "Add Video"
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-xl border border-white/15 bg-slate-950/90">
              <AnimatePresence mode="wait">
                {currentItem.type === "photo" ? (
                  <motion.div
                    key={currentItem.id}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.22 }}
                    className="relative aspect-[4/3] w-full overflow-hidden"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={currentItem.url}
                      alt={currentItem.caption || location.name}
                      className="h-full w-full object-cover"
                    />
                  </motion.div>
                ) : (
                  <motion.div
                    key={currentItem.id}
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.98 }}
                    transition={{ duration: 0.22 }}
                    className="relative flex aspect-[4/3] w-full items-center justify-center bg-black"
                  >
                    <video
                      src={currentItem.url}
                      poster={currentItem.thumbnailUrl ?? undefined}
                      controls
                      playsInline
                      className="max-h-full max-w-full rounded-lg object-contain"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              {activeItems.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={handlePrev}
                    aria-label="Previous media"
                    className="absolute left-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-slate-950/75 text-white backdrop-blur-md transition hover:border-cyan-300/50 hover:bg-slate-900"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={handleNext}
                    aria-label="Next media"
                    className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-slate-950/75 text-white backdrop-blur-md transition hover:border-cyan-300/50 hover:bg-slate-900"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </>
              ) : null}
            </div>

            {/* Caption + Author Metadata */}
            <div className="rounded-xl border border-white/10 bg-slate-900/55 p-3">
              <p className="text-xs leading-relaxed text-slate-100">
                {currentItem.caption ||
                  `${location.name}, ${location.country} — captured in orbit.`}
              </p>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <User className="h-3 w-3 text-cyan-300" />
                  {currentItem.authorName || "Explorer"}
                </span>
                <span>
                  {safeIndex + 1} / {activeItems.length}
                </span>
              </div>
            </div>

            {/* Thumbnail / Dot Strip */}
            {activeItems.length > 1 ? (
              <div className="flex items-center justify-center gap-1.5 pt-1">
                {activeItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => dispatch(setMediaIndex(idx))}
                    aria-label={`View ${item.type} ${idx + 1}`}
                    className={[
                      "h-1.5 rounded-full transition-all",
                      idx === safeIndex
                        ? "w-6 bg-cyan-300 shadow-[0_0_8px_rgba(103,232,249,0.8)]"
                        : "w-1.5 bg-white/25 hover:bg-white/50",
                    ].join(" ")}
                  />
                ))}
              </div>
            ) : null}
          </div>
        )}
      </GlassPanel>
    </motion.div>
  );
}
