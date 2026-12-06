"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Film,
  Hash,
  Layers,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  User,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { LocationBadge } from "@/components/ui/LocationBadge";
import { StarfieldBackdrop } from "@/components/ui/StarfieldBackdrop";
import {
  LocationPicker,
  type SelectedLocationFormState,
} from "@/components/upload/LocationPicker";
import { FamilyTagSelector } from "@/components/upload/FamilyTagSelector";
import {
  buildJumpMilestones,
  computeRowIndexForItem,
  getGalleryColumnCount,
} from "@/lib/gallery-helpers";
import {
  deleteLocationPinAction,
  updateLocationPinAction,
  updateLocationVisibilityAction,
} from "@/actions/locations";
import {
  deleteMediaPinAction,
  updateMediaCaptionAction,
} from "@/actions/media";
import type {
  AuthUserSummary,
  FamilyMemberDTO,
  LocationWithMediaDTO,
} from "@/types/geoorbit";

interface LocationGalleryViewProps {
  initialLocation: LocationWithMediaDTO;
  currentUser: AuthUserSummary;
  familyMembers: FamilyMemberDTO[];
}

export function LocationGalleryView({
  initialLocation,
  currentUser,
  familyMembers,
}: LocationGalleryViewProps) {
  const router = useRouter();
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const [location, setLocation] =
    useState<LocationWithMediaDTO>(initialLocation);
  const [filterTab, setFilterTab] = useState<"all" | "photo" | "video">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [jumpInput, setJumpInput] = useState("");
  const [columns, setColumns] = useState(3);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Per-item caption edit & delete state
  const [editingMediaId, setEditingMediaId] = useState<string | null>(null);
  const [editingCaption, setEditingCaption] = useState("");
  const [isSavingCaption, setIsSavingCaption] = useState(false);
  const [confirmDeleteMediaId, setConfirmDeleteMediaId] = useState<
    string | null
  >(null);
  const [deletingMediaId, setDeletingMediaId] = useState<string | null>(null);

  // Pin-level actions
  const [confirmDeletePin, setConfirmDeletePin] = useState(false);
  const [isDeletingPin, setIsDeletingPin] = useState(false);
  const [isTogglingVis, setIsTogglingVis] = useState(false);
  const [isEditPinOpen, setIsEditPinOpen] = useState(false);
  const [isSavingPin, setIsSavingPin] = useState(false);
  const [editPinError, setEditPinError] = useState<string | null>(null);
  const [editLocationState, setEditLocationState] =
    useState<SelectedLocationFormState>({
      locationId: initialLocation.id,
      name: initialLocation.name,
      country: initialLocation.country,
      geographyType: initialLocation.geographyType,
      visibility: initialLocation.visibility,
      latitude: initialLocation.latitude,
      longitude: initialLocation.longitude,
    });
  const [editTaggedIds, setEditTaggedIds] = useState<string[]>(
    () => initialLocation.taggedMembers?.map((m) => m.id) ?? []
  );

  // Fullscreen Lightbox state
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const updateCols = () => {
      setColumns(getGalleryColumnCount(el.clientWidth));
    };
    const observer = new ResizeObserver(updateCols);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const isAdmin = currentUser.role === "admin";
  const canManagePin =
    isAdmin ||
    location.userId === currentUser.id ||
    (location.userId === null &&
      location.media.some((m) => m.userId === currentUser.id));

  const filteredItems = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return location.media.filter((item) => {
      if (filterTab !== "all" && item.type !== filterTab) return false;
      if (!needle) return true;
      return (
        (item.caption?.toLowerCase().includes(needle) ?? false) ||
        (item.authorName?.toLowerCase().includes(needle) ?? false)
      );
    });
  }, [location.media, filterTab, searchQuery]);

  const rowCount = Math.ceil(filteredItems.length / columns);
  const milestones = useMemo(
    () => buildJumpMilestones(filteredItems.length),
    [filteredItems.length]
  );

  const rowVirtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 340,
    overscan: 3,
  });

  const closeLightbox = useCallback(() => {
    setLightboxIdx(null);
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
      // Ignore if browser blocks native fullscreen
    }
  }, []);

  const filteredCount = filteredItems.length;
  const handleLightboxPrev = useCallback(() => {
    if (filteredCount === 0) return;
    setLightboxIdx((prev) =>
      prev === null ? null : (prev - 1 + filteredCount) % filteredCount
    );
  }, [filteredCount]);

  const handleLightboxNext = useCallback(() => {
    if (filteredCount === 0) return;
    setLightboxIdx((prev) => (prev === null ? null : (prev + 1) % filteredCount));
  }, [filteredCount]);

  useEffect(() => {
    if (lightboxIdx === null && !isEditPinOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeLightbox();
        setIsEditPinOpen(false);
        return;
      }
      if (lightboxIdx !== null) {
        if (e.key === "ArrowLeft") handleLightboxPrev();
        else if (e.key === "ArrowRight") handleLightboxNext();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    lightboxIdx,
    isEditPinOpen,
    closeLightbox,
    handleLightboxPrev,
    handleLightboxNext,
  ]);

  const jumpToOneBasedIndex = (targetIdx: number) => {
    if (filteredItems.length === 0) return;
    const clamped = Math.max(1, Math.min(filteredItems.length, targetIdx));
    const rowIdx = computeRowIndexForItem(clamped, columns);
    rowVirtualizer.scrollToIndex(rowIdx, { align: "center" });

    const targetItem = filteredItems[clamped - 1];
    if (targetItem) {
      setHighlightedId(targetItem.id);
      window.setTimeout(() => {
        setHighlightedId((prev) => (prev === targetItem.id ? null : prev));
      }, 2200);
    }
  };

  const handleJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(jumpInput, 10);
    if (Number.isNaN(parsed)) return;
    jumpToOneBasedIndex(parsed);
  };

  const handleSaveCaption = async (mediaId: string) => {
    setIsSavingCaption(true);
    setActionError(null);
    try {
      const res = await updateMediaCaptionAction({
        mediaId,
        caption: editingCaption,
      });
      if (!res.success) {
        setActionError(res.error);
        return;
      }
      setLocation((prev) => ({
        ...prev,
        media: prev.media.map((m) =>
          m.id === mediaId ? { ...m, caption: res.caption } : m
        ),
      }));
      setEditingMediaId(null);
      router.refresh();
    } finally {
      setIsSavingCaption(false);
    }
  };

  const handleDeleteMedia = async (mediaId: string) => {
    if (confirmDeleteMediaId !== mediaId) {
      setConfirmDeleteMediaId(mediaId);
      setActionError(null);
      return;
    }

    setDeletingMediaId(mediaId);
    setActionError(null);
    try {
      const res = await deleteMediaPinAction(mediaId);
      if (!res.success) {
        setActionError(res.error);
        return;
      }
      setLocation((prev) => {
        const nextMedia = prev.media.filter((m) => m.id !== mediaId);
        const photos = nextMedia.filter((m) => m.type === "photo");
        const videos = nextMedia.filter((m) => m.type === "video");
        return {
          ...prev,
          media: nextMedia,
          mediaCount: nextMedia.length,
          photoCount: photos.length,
          videoCount: videos.length,
        };
      });
      setConfirmDeleteMediaId(null);
      router.refresh();
    } finally {
      setDeletingMediaId(null);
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
      setLocation((prev) => ({ ...prev, visibility: nextVis }));
      router.refresh();
    } finally {
      setIsTogglingVis(false);
    }
  };

  const openEditPinModal = () => {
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
    setEditPinError(null);
    setIsEditPinOpen(true);
  };

  const handleSavePinEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editLocationState.name.trim() || !editLocationState.country.trim()) {
      setEditPinError("Location name and country are required.");
      return;
    }
    setIsSavingPin(true);
    setEditPinError(null);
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
        setEditPinError(res.error);
        return;
      }
      setLocation(res.location);
      setIsEditPinOpen(false);
      router.refresh();
    } finally {
      setIsSavingPin(false);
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
      router.push("/");
      router.refresh();
    } finally {
      setIsDeletingPin(false);
    }
  };

  const activeLightboxItem =
    lightboxIdx !== null ? filteredItems[lightboxIdx] ?? null : null;

  return (
    <main className="relative flex h-screen w-full flex-col overflow-hidden bg-[#020612] text-slate-100">
      {/* Blurred Space & Ambient Nebula Backdrop */}
      <StarfieldBackdrop />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden backdrop-blur-2xl"
      >
        <div className="absolute left-1/2 top-1/2 h-[78vh] w-[78vh] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_35%_35%,rgba(56,189,248,0.22),rgba(30,58,138,0.28)_45%,rgba(2,6,23,0.1)_75%)] blur-3xl" />
      </div>

      {/* Top Sticky Header & Jump Bar */}
      <div className="relative z-10 mx-auto w-full max-w-7xl shrink-0 px-4 pt-5 pb-3 sm:px-6">
        <GlassPanel glow className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/75 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-300/50 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Earth</span>
              </Link>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
                    {location.name}
                  </h1>
                  <LocationBadge
                    geographyType={location.geographyType}
                    country={location.country}
                  />
                  <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-slate-900/70 px-2.5 py-0.5 font-mono text-[11px] text-slate-300">
                    <Compass className="h-3 w-3 text-cyan-300" />
                    {location.latitude.toFixed(2)}, {location.longitude.toFixed(2)}
                  </span>
                </div>

                {location.taggedMembers && location.taggedMembers.length > 0 ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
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
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canManagePin || isTogglingVis}
                onClick={handleToggleVisibility}
                className={[
                  "inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                  location.visibility === "private"
                    ? "border-amber-300/35 bg-amber-500/15 text-amber-200"
                    : "border-cyan-300/35 bg-cyan-500/15 text-cyan-200",
                  canManagePin ? "cursor-pointer hover:brightness-110" : "cursor-default",
                ].join(" ")}
              >
                {location.visibility === "private" ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <Users className="h-3.5 w-3.5" />
                )}
                <span>
                  {location.visibility === "private" ? "Private" : "Family"}
                </span>
              </button>

              <Link
                href={`/upload?locationId=${encodeURIComponent(location.id)}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/35 bg-cyan-500/15 px-3.5 py-1.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/25"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Media</span>
              </Link>

              {canManagePin ? (
                <>
                  <button
                    type="button"
                    onClick={openEditPinModal}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-cyan-300/45 hover:text-white"
                  >
                    <Pencil className="h-3.5 w-3.5 text-cyan-300" />
                    <span>Edit Pin</span>
                  </button>
                  <button
                    type="button"
                    disabled={isDeletingPin}
                    onClick={handleDeletePin}
                    className={[
                      "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition",
                      confirmDeletePin
                        ? "border-rose-400 bg-rose-600/80 text-white"
                        : "border-rose-400/30 bg-rose-500/10 text-rose-200 hover:bg-rose-500/25",
                    ].join(" ")}
                  >
                    {isDeletingPin ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {confirmDeletePin ? "Confirm Pin Delete" : "Delete Pin"}
                    </span>
                  </button>
                </>
              ) : null}
            </div>
          </div>

          {actionError ? (
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2 text-xs text-rose-200">
              {actionError}
            </div>
          ) : null}

          {/* Tabs + Search + Jump-To-# Bar */}
          <div className="flex flex-col gap-3 border-t border-white/10 pt-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFilterTab("all")}
                className={[
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  filterTab === "all"
                    ? "bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/40"
                    : "bg-slate-900/60 text-slate-400 hover:text-white",
                ].join(" ")}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>All ({location.media.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterTab("photo")}
                className={[
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  filterTab === "photo"
                    ? "bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/40"
                    : "bg-slate-900/60 text-slate-400 hover:text-white",
                ].join(" ")}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>Photos ({location.photoCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterTab("video")}
                className={[
                  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                  filterTab === "video"
                    ? "bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/40"
                    : "bg-slate-900/60 text-slate-400 hover:text-white",
                ].join(" ")}
              >
                <Film className="h-3.5 w-3.5" />
                <span>Videos ({location.videoCount})</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-56 sm:flex-none">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search captions or author..."
                  className="w-full rounded-xl border border-white/15 bg-slate-900/75 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                />
              </div>

              <form
                onSubmit={handleJumpSubmit}
                className="flex items-center gap-1.5"
              >
                <div className="relative w-28">
                  <Hash className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-cyan-300" />
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, filteredItems.length)}
                    value={jumpInput}
                    onChange={(e) => setJumpInput(e.target.value)}
                    placeholder={`1-${Math.max(1, filteredItems.length)}`}
                    aria-label="Jump to photo or video number"
                    className="w-full rounded-xl border border-white/15 bg-slate-900/75 py-1.5 pl-7 pr-2 font-mono text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="rounded-xl border border-cyan-300/35 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/25"
                >
                  Jump
                </button>
              </form>
            </div>
          </div>

          {milestones.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Quick Jump:
              </span>
              {milestones.map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => jumpToOneBasedIndex(num)}
                  className="rounded-full border border-white/10 bg-slate-900/70 px-2.5 py-0.5 font-mono text-[10px] font-medium text-cyan-200 transition hover:border-cyan-300/45 hover:bg-cyan-500/15"
                >
                  #{num}
                </button>
              ))}
            </div>
          ) : null}
        </GlassPanel>
      </div>

      {/* Virtualized Scrollable Media Grid (handles 400+ photos & videos smoothly) */}
      <div
        ref={scrollRef}
        className="custom-scrollbar relative z-10 mx-auto min-h-0 w-full max-w-7xl flex-1 overflow-y-auto px-4 pb-10 sm:px-6"
      >
        {filteredItems.length === 0 ? (
          <GlassPanel className="mt-4 p-10 text-center">
            <Camera className="mx-auto mb-2 h-8 w-8 text-cyan-300/70" />
            <p className="text-sm font-semibold text-white">
              No matching photos or videos found
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Clear your search filter or upload new media to {location.name}.
            </p>
          </GlassPanel>
        ) : (
          <div
            style={{
              height: `${rowVirtualizer.getTotalSize()}px`,
              width: "100%",
              position: "relative",
            }}
          >
            {rowVirtualizer.getVirtualItems().map((virtualRow) => {
              const startIdx = virtualRow.index * columns;
              const rowItems = filteredItems.slice(startIdx, startIdx + columns);

              return (
                <div
                  key={virtualRow.key}
                  data-index={virtualRow.index}
                  ref={rowVirtualizer.measureElement}
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: "100%",
                    transform: `translateY(${virtualRow.start}px)`,
                    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                  }}
                  className="grid gap-4 pb-4"
                >
                  {rowItems.map((item, colOffset) => {
                    const globalIdx = startIdx + colOffset;
                    const oneBased = globalIdx + 1;
                    const canModifyItem =
                      canManagePin || item.userId === currentUser.id;
                    const isHighlighted = highlightedId === item.id;
                    const isEditingThis = editingMediaId === item.id;

                    return (
                      <div
                        key={item.id}
                        data-media-index={oneBased}
                        className={[
                          "flex flex-col overflow-hidden rounded-2xl border bg-slate-950/80 backdrop-blur-xl transition",
                          isHighlighted
                            ? "border-cyan-300 ring-2 ring-cyan-400/70 shadow-[0_0_30px_rgba(34,211,238,0.45)]"
                            : "border-white/15 hover:border-cyan-300/35",
                        ].join(" ")}
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden bg-black">
                          <span className="absolute left-2.5 top-2.5 z-10 rounded-full border border-white/20 bg-slate-950/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-cyan-200 backdrop-blur-md">
                            #{oneBased}
                          </span>

                          <button
                            type="button"
                            onClick={() => setLightboxIdx(globalIdx)}
                            aria-label={`Open item ${oneBased} fullscreen`}
                            className="absolute right-2.5 top-2.5 z-10 inline-flex items-center gap-1 rounded-full border border-white/20 bg-slate-950/80 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-md transition hover:border-cyan-300/60 hover:bg-cyan-500/25"
                          >
                            <Maximize2 className="h-3 w-3" />
                            <span>Full Screen</span>
                          </button>

                          {item.type === "photo" ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.url}
                              alt={item.caption || `${location.name} #${oneBased}`}
                              loading="lazy"
                              onClick={() => setLightboxIdx(globalIdx)}
                              className="h-full w-full cursor-zoom-in object-cover"
                            />
                          ) : (
                            <video
                              src={item.url}
                              poster={item.thumbnailUrl ?? undefined}
                              preload="metadata"
                              controls
                              playsInline
                              className="h-full w-full object-contain"
                            />
                          )}
                        </div>

                        <div className="flex flex-1 flex-col justify-between gap-2.5 p-3">
                          {isEditingThis ? (
                            <div className="space-y-2">
                              <input
                                type="text"
                                maxLength={240}
                                value={editingCaption}
                                onChange={(e) => setEditingCaption(e.target.value)}
                                placeholder="Write a caption..."
                                aria-label="Edit media caption"
                                className="w-full rounded-lg border border-cyan-300/40 bg-slate-900 px-2.5 py-1.5 text-xs text-white focus:outline-none"
                              />
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setEditingMediaId(null)}
                                  className="rounded-lg border border-white/15 px-2.5 py-1 text-[11px] text-slate-300 hover:bg-white/5"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={isSavingCaption}
                                  onClick={() => void handleSaveCaption(item.id)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-cyan-300/40 bg-cyan-500/20 px-2.5 py-1 text-[11px] font-semibold text-cyan-100 hover:bg-cyan-500/30 disabled:opacity-60"
                                >
                                  {isSavingCaption ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Check className="h-3 w-3" />
                                  )}
                                  <span>Save</span>
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="line-clamp-2 text-xs leading-relaxed text-slate-200">
                              {item.caption ||
                                `${location.name}, ${location.country} — #${oneBased}`}
                            </p>
                          )}

                          <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px]">
                            <span className="inline-flex min-w-0 items-center gap-1 truncate text-slate-400">
                              <User className="h-3 w-3 shrink-0 text-cyan-300" />
                              <span className="truncate">
                                {item.authorName || "Explorer"}
                              </span>
                            </span>

                            {canModifyItem ? (
                              <div className="flex shrink-0 items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingMediaId(item.id);
                                    setEditingCaption(item.caption ?? "");
                                    setConfirmDeleteMediaId(null);
                                  }}
                                  aria-label={`Edit item ${oneBased}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[10px] font-semibold text-cyan-200 transition hover:border-cyan-300/40 hover:bg-cyan-500/15"
                                >
                                  <Pencil className="h-2.5 w-2.5" />
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingMediaId === item.id}
                                  onClick={() => void handleDeleteMedia(item.id)}
                                  aria-label={
                                    confirmDeleteMediaId === item.id
                                      ? `Confirm delete item ${oneBased}`
                                      : `Delete item ${oneBased}`
                                  }
                                  className={[
                                    "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-semibold transition",
                                    confirmDeleteMediaId === item.id
                                      ? "border-rose-400 bg-rose-600/85 text-white"
                                      : "border-rose-400/25 bg-rose-500/10 text-rose-200 hover:bg-rose-500/25",
                                  ].join(" ")}
                                >
                                  {deletingMediaId === item.id ? (
                                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="h-2.5 w-2.5" />
                                  )}
                                  <span>
                                    {confirmDeleteMediaId === item.id
                                      ? "Confirm"
                                      : "Delete"}
                                  </span>
                                </button>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Fullscreen Media Lightbox Modal */}
      {activeLightboxItem && typeof document !== "undefined"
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
                      {(lightboxIdx ?? 0) + 1} / {filteredItems.length}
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
                  {activeLightboxItem.type === "photo" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeLightboxItem.url}
                      alt={activeLightboxItem.caption || location.name}
                      className="h-full w-full select-none rounded-xl object-contain"
                    />
                  ) : (
                    <video
                      key={`fs-${activeLightboxItem.id}`}
                      src={activeLightboxItem.url}
                      poster={activeLightboxItem.thumbnailUrl ?? undefined}
                      controls
                      autoPlay
                      playsInline
                      className="h-full w-full rounded-xl object-contain"
                    />
                  )}

                  {filteredItems.length > 1 ? (
                    <>
                      <button
                        type="button"
                        onClick={handleLightboxPrev}
                        aria-label="Previous media"
                        className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-slate-950/80 text-white transition hover:border-cyan-300/60 hover:bg-slate-900"
                      >
                        <ChevronLeft className="h-5 w-5" />
                      </button>
                      <button
                        type="button"
                        onClick={handleLightboxNext}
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
                    {activeLightboxItem.caption ||
                      `${location.name}, ${location.country}`}
                  </p>
                  <span className="shrink-0 text-slate-400">
                    By {activeLightboxItem.authorName || "Explorer"}
                  </span>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {/* Edit Pin Modal */}
      {isEditPinOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Edit pin ${location.name}`}
              onClick={() => setIsEditPinOpen(false)}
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
                      Update pin details, coordinates, visibility, or tagged
                      family members.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEditPinOpen(false)}
                    aria-label="Close edit pin dialog"
                    className="rounded-full border border-white/15 bg-white/5 p-1.5 text-slate-300 transition hover:bg-white/15 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <form onSubmit={handleSavePinEdit} className="space-y-4">
                  <LocationPicker
                    value={editLocationState}
                    onChange={setEditLocationState}
                  />

                  <FamilyTagSelector
                    familyMembers={familyMembers}
                    ownerId={location.userId ?? currentUser.id}
                    selectedIds={editTaggedIds}
                    onChange={setEditTaggedIds}
                    visibility={editLocationState.visibility}
                  />

                  {editPinError ? (
                    <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                      {editPinError}
                    </div>
                  ) : null}

                  <div className="flex items-center justify-end gap-2.5 border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => setIsEditPinOpen(false)}
                      className="rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-300 transition hover:bg-white/5 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSavingPin}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-300/45 bg-gradient-to-r from-cyan-500/30 to-indigo-500/30 px-5 py-2 text-xs font-semibold text-white transition hover:border-cyan-300/75 hover:from-cyan-500/45 hover:to-indigo-500/45 disabled:opacity-60"
                    >
                      {isSavingPin ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Save className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {isSavingPin ? "Saving..." : "Save Pin Changes"}
                      </span>
                    </button>
                  </div>
                </form>
              </div>
            </div>,
            document.body
          )
        : null}
    </main>
  );
}
