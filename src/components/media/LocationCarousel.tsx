"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Compass,
  Film,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  Save,
  Trash2,
  User,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { LocationBadge } from "@/components/ui/LocationBadge";
import { MediaCardPlaceholder } from "@/components/ui/MediaCard";
import {
  LocationPicker,
  type SelectedLocationFormState,
} from "@/components/upload/LocationPicker";
import { FamilyTagSelector } from "@/components/upload/FamilyTagSelector";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  backToOrbit,
  removeLocation,
  removeMediaFromLocation,
  setMediaIndex,
  setMediaTab,
  updateLocationPinState,
  updateLocationVisibilityState,
} from "@/store/globeSlice";
import { deleteMediaPinAction } from "@/actions/media";
import {
  deleteLocationPinAction,
  updateLocationPinAction,
  updateLocationVisibilityAction,
} from "@/actions/locations";

export function LocationCarousel() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { locations, familyMembers, selectedLocationId, mediaModal, authState } =
    useAppSelector((state) => state.globe);

  const [confirmDeleteMediaId, setConfirmDeleteMediaId] = useState<
    string | null
  >(null);
  const [confirmDeletePin, setConfirmDeletePin] = useState(false);
  const [isDeletingMedia, setIsDeletingMedia] = useState(false);
  const [isDeletingPin, setIsDeletingPin] = useState(false);
  const [isTogglingVis, setIsTogglingVis] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editLocationState, setEditLocationState] =
    useState<SelectedLocationFormState>({
      locationId: null,
      name: "",
      country: "",
      geographyType: "mountain",
      visibility: "family",
      latitude: 0,
      longitude: 0,
    });
  const [editTaggedIds, setEditTaggedIds] = useState<string[]>([]);

  const location = locations.find((loc) => loc.id === selectedLocationId);

  const photos = location?.media.filter((m) => m.type === "photo") ?? [];
  const videos = location?.media.filter((m) => m.type === "video") ?? [];

  const activeItems = mediaModal.activeTab === "photo" ? photos : videos;
  const activeCount = activeItems.length;
  const safeIndex =
    activeCount > 0 ? Math.min(mediaModal.activeIndex, activeCount - 1) : 0;
  const currentItem = activeItems[safeIndex] ?? null;

  const handlePrev = useCallback(() => {
    if (activeCount === 0) return;
    setConfirmDeleteMediaId(null);
    const nextIdx = (safeIndex - 1 + activeCount) % activeCount;
    dispatch(setMediaIndex(nextIdx));
  }, [activeCount, dispatch, safeIndex]);

  const handleNext = useCallback(() => {
    if (activeCount === 0) return;
    setConfirmDeleteMediaId(null);
    const nextIdx = (safeIndex + 1) % activeCount;
    dispatch(setMediaIndex(nextIdx));
  }, [activeCount, dispatch, safeIndex]);

  useEffect(() => {
    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const closeLightbox = useCallback(() => {
    setIsLightboxOpen(false);
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  }, []);

  const toggleNativeFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Browser blocked native fullscreen request; full-viewport modal remains active
    }
  }, []);

  useEffect(() => {
    if (!isLightboxOpen && !isEditModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeLightbox();
        setIsEditModalOpen(false);
        return;
      }
      if (isLightboxOpen) {
        if (e.key === "ArrowLeft") handlePrev();
        else if (e.key === "ArrowRight") handleNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isLightboxOpen, isEditModalOpen, handlePrev, handleNext, closeLightbox]);

  if (!location) return null;

  const openEditModal = () => {
    setEditLocationState({
      locationId: location.id,
      name: location.name,
      country: location.country,
      geographyType: location.geographyType,
      visibility: location.visibility,
      latitude: location.latitude,
      longitude: location.longitude,
    });
    setEditTaggedIds(location.taggedMembers?.map((m) => m.id) ?? []);
    setEditError(null);
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editLocationState.name.trim() || !editLocationState.country.trim()) {
      setEditError("Location name and country are required.");
      return;
    }

    setIsSavingEdit(true);
    setEditError(null);
    try {
      const res = await updateLocationPinAction({
        locationId: location.id,
        name: editLocationState.name,
        country: editLocationState.country,
        geographyType: editLocationState.geographyType,
        visibility: editLocationState.visibility,
        latitude: editLocationState.latitude,
        longitude: editLocationState.longitude,
        taggedUserIds: editTaggedIds,
      });

      if (!res.success) {
        setEditError(res.error);
        return;
      }

      dispatch(updateLocationPinState(res.location));
      setIsEditModalOpen(false);
      router.refresh();
    } finally {
      setIsSavingEdit(false);
    }
  };

  const currentUser = authState.user;
  const isAdmin = currentUser?.role === "admin";
  const canManagePin =
    Boolean(currentUser) &&
    (isAdmin ||
      location.userId === currentUser?.id ||
      (location.userId === null &&
        location.media.some((m) => m.userId === currentUser?.id)));

  const canDeleteCurrentMedia =
    Boolean(currentItem && currentUser) &&
    (canManagePin || currentItem?.userId === currentUser?.id);

  const uploadLocationHref = `/upload?locationId=${encodeURIComponent(location.id)}`;

  const handleDeleteCurrentMedia = async () => {
    if (!currentItem) return;
    if (confirmDeleteMediaId !== currentItem.id) {
      setConfirmDeleteMediaId(currentItem.id);
      setActionError(null);
      return;
    }

    setIsDeletingMedia(true);
    setActionError(null);
    try {
      const res = await deleteMediaPinAction(currentItem.id);
      if (!res.success) {
        setActionError(res.error);
        return;
      }
      dispatch(
        removeMediaFromLocation({
          locationId: location.id,
          mediaId: currentItem.id,
        })
      );
      setConfirmDeleteMediaId(null);
      router.refresh();
    } finally {
      setIsDeletingMedia(false);
    }
  };

  const handleDeletePin = async () => {
    if (!confirmDeletePin) {
      setConfirmDeletePin(true);
      setActionError(null);
      return;
    }

    setIsDeletingPin(true);
    setActionError(null);
    try {
      const res = await deleteLocationPinAction(location.id);
      if (!res.success) {
        setActionError(res.error);
        return;
      }
      dispatch(removeLocation(location.id));
      setConfirmDeletePin(false);
      router.refresh();
    } finally {
      setIsDeletingPin(false);
    }
  };

  const handleToggleVisibility = async () => {
    if (!canManagePin || isTogglingVis) return;
    const nextVis = location.visibility === "private" ? "family" : "private";
    setIsTogglingVis(true);
    setActionError(null);
    try {
      const res = await updateLocationVisibilityAction(location.id, nextVis);
      if (!res.success) {
        setActionError(res.error);
        return;
      }
      dispatch(
        updateLocationVisibilityState({
          locationId: location.id,
          visibility: nextVis,
        })
      );
      router.refresh();
    } finally {
      setIsTogglingVis(false);
    }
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

          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-slate-900/70 px-2.5 py-1 font-mono text-[11px] text-slate-300">
              <Compass className="h-3 w-3 text-cyan-300" />
              {location.latitude.toFixed(2)}, {location.longitude.toFixed(2)}
            </span>

            {canManagePin ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={openEditModal}
                  title="Edit pin location & tag family members"
                  className="inline-flex items-center gap-1 rounded-full border border-cyan-300/30 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 transition hover:border-cyan-300/60 hover:bg-cyan-500/20"
                >
                  <Pencil className="h-3 w-3" />
                  <span>Edit Pin</span>
                </button>
                <button
                  type="button"
                  disabled={isDeletingPin}
                  onClick={handleDeletePin}
                  title="Delete entire pin and all media"
                  className={[
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition",
                    confirmDeletePin
                      ? "border-rose-400 bg-rose-500/30 text-rose-100"
                      : "border-rose-400/25 bg-rose-500/10 text-rose-300 hover:border-rose-400/50 hover:bg-rose-500/20",
                  ].join(" ")}
                >
                  {isDeletingPin ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Trash2 className="h-3 w-3" />
                  )}
                  <span>
                    {confirmDeletePin ? "Confirm Pin Delete" : "Delete Pin"}
                  </span>
                </button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Location Header + Visibility Badge */}
        <div className="mb-4">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-lg font-bold tracking-tight text-white">
              {location.name}
            </h2>
            <button
              type="button"
              disabled={!canManagePin || isTogglingVis}
              onClick={handleToggleVisibility}
              title={
                canManagePin
                  ? "Click to switch between Private and Family visibility"
                  : undefined
              }
              className={[
                "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition",
                location.visibility === "private"
                  ? "border-amber-300/35 bg-amber-500/15 text-amber-200"
                  : "border-cyan-300/35 bg-cyan-500/15 text-cyan-200",
                canManagePin ? "cursor-pointer hover:brightness-110" : "cursor-default",
              ].join(" ")}
            >
              {location.visibility === "private" ? (
                <Lock className="h-3 w-3" />
              ) : (
                <Users className="h-3 w-3" />
              )}
              <span>
                {location.visibility === "private" ? "Private" : "Family"}
              </span>
            </button>
          </div>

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

          {location.taggedMembers && location.taggedMembers.length > 0 ? (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400 uppercase">
                <UserCheck className="h-3 w-3 text-cyan-300" />
                Tagged:
              </span>
              {location.taggedMembers.map((member) => (
                <span
                  key={member.id}
                  className="rounded-full border border-cyan-300/25 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-medium text-cyan-100"
                >
                  {member.username}
                </span>
              ))}
            </div>
          ) : null}
        </div>

        {actionError ? (
          <div className="mb-3 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {actionError}
          </div>
        ) : null}

        {/* Dedicated Photos / Videos Tabs */}
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-slate-900/70 p-1">
          <button
            type="button"
            onClick={() => {
              setConfirmDeleteMediaId(null);
              dispatch(setMediaTab("photo"));
            }}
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
            onClick={() => {
              setConfirmDeleteMediaId(null);
              dispatch(setMediaTab("video"));
            }}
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
            subtitle={`Upload a ${mediaModal.activeTab} to ${location.name}.`}
            uploadHref={uploadLocationHref}
            ctaLabel={
              mediaModal.activeTab === "photo" ? "Add Photo" : "Add Video"
            }
          />
        ) : (
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-xl border border-white/15 bg-slate-950/90">
              <button
                type="button"
                onClick={() => setIsLightboxOpen(true)}
                aria-label="View fullscreen"
                title="View fullscreen"
                className="absolute left-2.5 top-2.5 z-20 inline-flex items-center gap-1 rounded-full border border-white/20 bg-slate-950/75 px-2.5 py-1 text-[11px] font-semibold text-cyan-100 backdrop-blur-md transition hover:border-cyan-300/60 hover:bg-cyan-500/25 hover:text-white"
              >
                <Maximize2 className="h-3 w-3" />
                <span>Full Screen</span>
              </button>

              {canDeleteCurrentMedia ? (
                <button
                  type="button"
                  disabled={isDeletingMedia}
                  onClick={handleDeleteCurrentMedia}
                  title="Delete this photo/video"
                  className={[
                    "absolute right-2.5 top-2.5 z-20 inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold backdrop-blur-md transition",
                    confirmDeleteMediaId === currentItem.id
                      ? "border-rose-400 bg-rose-600/85 text-white"
                      : "border-white/20 bg-slate-950/75 text-rose-200 hover:border-rose-400/60 hover:bg-rose-500/35 hover:text-white",
                  ].join(" ")}
                >
                  {isDeletingMedia ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Trash2 className="h-3 w-3" />
                  )}
                  <span>
                    {confirmDeleteMediaId === currentItem.id
                      ? "Confirm Delete"
                      : "Delete"}
                  </span>
                </button>
              ) : null}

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
                      onClick={() => setIsLightboxOpen(true)}
                      className="h-full w-full cursor-zoom-in object-cover"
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

            {/* Dot Strip */}
            {activeItems.length > 1 ? (
              <div className="flex items-center justify-center gap-1.5 pt-1">
                {activeItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setConfirmDeleteMediaId(null);
                      dispatch(setMediaIndex(idx));
                    }}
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

      {/* Fullscreen Media Lightbox Modal */}
      {isLightboxOpen && currentItem && typeof document !== "undefined"
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`${location.name} fullscreen viewer`}
              onClick={closeLightbox}
              className="fixed inset-0 z-50 flex h-screen w-screen flex-col justify-between bg-slate-950/98 p-3 backdrop-blur-xl sm:p-5"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="mx-auto flex h-full w-full max-w-[96vw] flex-col gap-3"
              >
                <div className="flex w-full shrink-0 items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-white">
                      {location.name}, {location.country}
                    </span>
                    <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] text-cyan-200">
                      {safeIndex + 1} / {activeItems.length}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleNativeFullscreen()}
                      aria-label={
                        isNativeFullscreen
                          ? "Exit browser fullscreen"
                          : "Toggle browser fullscreen"
                      }
                      title={
                        isNativeFullscreen
                          ? "Exit browser fullscreen"
                          : "Expand to browser fullscreen"
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/30 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/25"
                    >
                      {isNativeFullscreen ? (
                        <Minimize2 className="h-3.5 w-3.5" />
                      ) : (
                        <Maximize2 className="h-3.5 w-3.5" />
                      )}
                      <span className="hidden sm:inline">
                        {isNativeFullscreen ? "Windowed" : "OS Fullscreen"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={closeLightbox}
                      aria-label="Close fullscreen viewer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                    >
                      <X className="h-4 w-4" />
                      <span>Close</span>
                    </button>
                  </div>
                </div>

                <div className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden rounded-2xl border border-white/15 bg-black/95 p-2 sm:p-3">
                  {currentItem.type === "photo" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={currentItem.url}
                      alt={currentItem.caption || location.name}
                      className="h-full w-full select-none rounded-xl object-contain"
                    />
                  ) : (
                    <video
                      key={`fs-${currentItem.id}`}
                      src={currentItem.url}
                      poster={currentItem.thumbnailUrl ?? undefined}
                      controls
                      autoPlay
                      playsInline
                      className="h-full w-full rounded-xl object-contain"
                    />
                  )}

                  {activeItems.length > 1 ? (
                    <>
                      <button
                        type="button"
                        onClick={handlePrev}
                        aria-label="Previous media"
                        className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-slate-950/80 text-white transition hover:border-cyan-300/60 hover:bg-slate-900"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleNext}
                        aria-label="Next media"
                        className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-slate-950/80 text-white transition hover:border-cyan-300/60 hover:bg-slate-900"
                      >
                        <ChevronRight className="h-5 w-5" />
                      </button>
                    </>
                  ) : null}
                </div>

                <div className="flex w-full shrink-0 items-center justify-between text-xs text-slate-300">
                  <p className="truncate">
                    {currentItem.caption ||
                      `${location.name}, ${location.country}`}
                  </p>
                  <span className="shrink-0 text-slate-400">
                    By {currentItem.authorName || "Explorer"}
                  </span>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {/* Edit Pin Modal (Location Search, Coordinates, Terrain, Visibility, & Family Tags) */}
      {isEditModalOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Edit pin ${location.name}`}
              onClick={() => setIsEditModalOpen(false)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xl"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-cyan-300/30 bg-[#060d1f]/95 p-5 shadow-[0_25px_70px_rgba(2,6,23,0.9)] sm:p-6"
              >
                <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/10 pb-3">
                  <div>
                    <h3 className="text-base font-bold text-white">
                      Edit Pin Location & Family Tags
                    </h3>
                    <p className="text-xs text-slate-400">
                      Search a new place on Earth, update terrain or visibility,
                      and choose which family members can see this pin.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    aria-label="Close edit pin dialog"
                    className="rounded-full border border-white/15 bg-white/5 p-1.5 text-slate-300 transition hover:bg-white/15 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveEdit} className="space-y-4">
                  <LocationPicker
                    value={editLocationState}
                    onChange={setEditLocationState}
                  />

                  <FamilyTagSelector
                    familyMembers={familyMembers}
                    ownerId={location.userId ?? currentUser?.id ?? null}
                    selectedIds={editTaggedIds}
                    onChange={setEditTaggedIds}
                    visibility={editLocationState.visibility}
                  />

                  {editError ? (
                    <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                      {editError}
                    </div>
                  ) : null}

                  <div className="flex items-center justify-end gap-2.5 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => setIsEditModalOpen(false)}
                      className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/5 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingEdit}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300/45 bg-gradient-to-r from-cyan-500/30 to-indigo-500/30 px-5 py-2 text-xs font-semibold text-white transition hover:border-cyan-300/75 hover:from-cyan-500/45 hover:to-indigo-500/45 disabled:opacity-60"
                    >
                      {isSavingEdit ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      <span>{isSavingEdit ? "Saving..." : "Save Pin Changes"}</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body
          )
        : null}
    </motion.div>
  );
}
