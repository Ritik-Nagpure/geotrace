"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import exifr from "exifr";
import {
  ArrowLeft,
  CheckCircle2,
  CloudUpload,
  Film,
  ImagePlus,
  Loader2,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { StarfieldBackdrop } from "@/components/ui/StarfieldBackdrop";
import {
  LocationPicker,
  type SelectedLocationFormState,
} from "@/components/upload/LocationPicker";
import { FamilyTagSelector } from "@/components/upload/FamilyTagSelector";
import {
  inferMediaTypeFromMime,
  uploadFileDirectToSupabase,
  uploadFileWithSignedUrl,
} from "@/lib/storage";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { createMediaPinAction } from "@/actions/media";
import type {
  FamilyMemberDTO,
  LocationWithMediaDTO,
} from "@/types/geoorbit";

interface MediaUploaderProps {
  userId: string;
  prefilledLocation?: LocationWithMediaDTO | null;
  existingLocations?: LocationWithMediaDTO[];
  familyMembers?: FamilyMemberDTO[];
}

interface QueuedMediaItem {
  id: string;
  file: File;
  previewUrl: string;
  mediaType: "photo" | "video";
  caption: string;
}

export function MediaUploader({
  userId,
  prefilledLocation,
  existingLocations = [],
  familyMembers = [],
}: MediaUploaderProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [items, setItems] = useState<QueuedMediaItem[]>([]);
  const [sharedCaption, setSharedCaption] = useState("");
  const [taggedUserIds, setTaggedUserIds] = useState<string[]>(
    () => prefilledLocation?.taggedMembers?.map((m) => m.id) ?? []
  );
  const [isDragging, setIsDragging] = useState(false);
  const [exifNotice, setExifNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadStep, setUploadStep] = useState<string>("");

  const [locationState, setLocationState] = useState<SelectedLocationFormState>(
    () =>
      prefilledLocation
        ? {
            locationId: prefilledLocation.id,
            name: prefilledLocation.name,
            country: prefilledLocation.country,
            geographyType: prefilledLocation.geographyType,
            visibility: prefilledLocation.visibility,
            latitude: prefilledLocation.latitude,
            longitude: prefilledLocation.longitude,
          }
        : {
            locationId: null,
            name: "",
            country: "",
            geographyType: "mountain",
            visibility: "family",
            latitude: 45.9766,
            longitude: 7.6585,
          }
  );

  const handleFilesPicked = async (fileList: FileList | File[]) => {
    setError(null);
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const accepted: QueuedMediaItem[] = [];
    const rejectedNames: string[] = [];

    for (const file of incoming) {
      const inferred = inferMediaTypeFromMime(file.type);
      if (!inferred) {
        rejectedNames.push(file.name);
        continue;
      }
      accepted.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        mediaType: inferred,
        caption: "",
      });
    }

    if (rejectedNames.length > 0) {
      setError(
        `Unsupported format for: ${rejectedNames.join(", ")}. Allowed: JPG, PNG, WebP, MP4, WebM.`
      );
    }

    if (accepted.length === 0) return;

    setItems((prev) => [...prev, ...accepted]);

    // Extract GPS EXIF metadata from the first photo with coordinates if not already set
    if (!prefilledLocation && !exifNotice) {
      for (const item of accepted) {
        if (item.mediaType !== "photo") continue;
        try {
          const gps = await exifr.gps(item.file);
          if (
            gps &&
            typeof gps.latitude === "number" &&
            typeof gps.longitude === "number" &&
            !Number.isNaN(gps.latitude) &&
            !Number.isNaN(gps.longitude)
          ) {
            const lat = Number(gps.latitude.toFixed(5));
            const lng = Number(gps.longitude.toFixed(5));

            setLocationState((prev) => ({
              ...prev,
              locationId: null,
              latitude: lat,
              longitude: lng,
            }));
            setExifNotice(
              `GPS coordinates extracted from ${item.file.name} (${lat.toFixed(3)}°, ${lng.toFixed(3)}°)`
            );

            const res = await fetch(
              `/api/geocode?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`
            ).catch(() => null);
            if (res?.ok) {
              const geo = (await res.json()) as {
                display_name?: string;
                address?: {
                  country?: string;
                  city?: string;
                  town?: string;
                  village?: string;
                  state?: string;
                };
              };
              const nameGuess =
                geo.address?.city ||
                geo.address?.town ||
                geo.address?.village ||
                geo.address?.state ||
                geo.display_name?.split(",")[0] ||
                "";
              const countryGuess = geo.address?.country || "";
              if (nameGuess || countryGuess) {
                setLocationState((prev) => ({
                  ...prev,
                  name: prev.name || nameGuess,
                  country: prev.country || countryGuess,
                }));
              }
            }
            break;
          }
        } catch {
          // Photo has no EXIF GPS metadata; continue checking remaining photos.
        }
      }
    }
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((i) => i.id !== id);
    });
  };

  const updateItemCaption = (id: string, caption: string) => {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, caption } : item))
    );
  };

  const uploadSingleFile = async (
    file: File,
    mediaType: "photo" | "video"
  ): Promise<string> => {
    let uploadedUrl = "";

    const signedRes = await fetch("/api/storage/signed-upload", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type,
        fileSize: file.size,
      }),
    }).catch(() => null);

    if (signedRes?.ok) {
      const signedData = (await signedRes.json()) as {
        path: string;
        token: string;
      };
      try {
        uploadedUrl = await uploadFileWithSignedUrl({
          file,
          objectPath: signedData.path,
          token: signedData.token,
        });
      } catch {
        uploadedUrl = "";
      }
    }

    if (!uploadedUrl && isSupabaseConfigured()) {
      try {
        uploadedUrl = await uploadFileDirectToSupabase({
          file,
          userId,
          mediaType,
        });
      } catch {
        uploadedUrl = "";
      }
    }

    if (!uploadedUrl) {
      const formData = new FormData();
      formData.append("file", file);

      const fallbackRes = await fetch("/api/media/upload", {
        method: "POST",
        body: formData,
      });
      const fallbackJson = (await fallbackRes.json()) as {
        url?: string;
        error?: string;
      };

      if (!fallbackRes.ok || !fallbackJson.url) {
        throw new Error(fallbackJson.error || "Failed to store media file.");
      }
      uploadedUrl = fallbackJson.url;
    }

    return uploadedUrl;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (items.length === 0) {
      setError("Please select at least one photo or video to upload.");
      return;
    }

    if (!locationState.name.trim() || !locationState.country.trim()) {
      setError("Please specify a location name and country.");
      return;
    }

    setIsSubmitting(true);
    try {
      let activeLocationId = locationState.locationId;

      for (let idx = 0; idx < items.length; idx++) {
        const item = items[idx];
        setUploadStep(
          items.length === 1
            ? "Uploading and pinning media..."
            : `Uploading ${idx + 1} of ${items.length}: ${item.file.name}...`
        );

        const uploadedUrl = await uploadSingleFile(item.file, item.mediaType);
        const resolvedCaption =
          item.caption.trim() || sharedCaption.trim() || null;

        const result = await createMediaPinAction({
          locationId: activeLocationId,
          taggedUserIds: idx === 0 ? taggedUserIds : [],
          name: locationState.name,
          country: locationState.country,
          geographyType: locationState.geographyType,
          visibility: locationState.visibility,
          latitude: locationState.latitude,
          longitude: locationState.longitude,
          type: item.mediaType,
          url: uploadedUrl,
          thumbnailUrl: item.mediaType === "photo" ? uploadedUrl : null,
          caption: resolvedCaption,
        });

        if (!result.success) {
          setError(result.error);
          return;
        }

        // Reuse created locationId for remaining files in the same batch
        activeLocationId = result.locationId;
      }

      router.push("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to upload and pin media."
      );
    } finally {
      setIsSubmitting(false);
      setUploadStep("");
    }
  };

  return (
    <main className="relative min-h-screen px-4 py-10 text-slate-100">
      <StarfieldBackdrop />

      <div className="relative z-10 mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-slate-950/70 px-4 py-2 text-xs font-semibold text-slate-200 backdrop-blur-xl transition hover:border-cyan-300/45 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Earth</span>
          </Link>

          <span className="rounded-full border border-cyan-300/25 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-200">
            Pin Media to Orbit
          </span>
        </div>

        <GlassPanel glow className="p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Upload & Pin Travel Media
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Add one or more high-res photos or videos, auto-detect GPS EXIF
              metadata, and anchor them to a real-world coordinate on the 3D
              globe.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Hidden Multi-File Input (always mounted so Add More always works) */}
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) {
                  void handleFilesPicked(e.target.files);
                }
                e.target.value = "";
              }}
              className="hidden"
            />

            {/* Queued Media Previews (when 1+ files are selected) */}
            {items.length > 0 ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-cyan-200">
                    {items.length} {items.length === 1 ? "file" : "files"} ready
                    to pin
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/40 bg-cyan-500/15 px-3.5 py-1.5 text-xs font-semibold text-cyan-100 transition hover:border-cyan-300/70 hover:bg-cyan-500/25"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add More Photos / Videos</span>
                  </button>
                </div>

                {exifNotice ? (
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 text-[11px] text-emerald-200">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{exifNotice}</span>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="relative flex flex-col gap-2.5 rounded-2xl border border-white/15 bg-slate-950/80 p-3"
                    >
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label={`Remove ${item.file.name}`}
                        className="absolute right-2.5 top-2.5 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-white/20 bg-slate-900/90 text-slate-200 transition hover:bg-rose-500/35 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>

                      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-white/10 bg-black">
                        {item.mediaType === "photo" ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.previewUrl}
                            alt={item.file.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <video
                            src={item.previewUrl}
                            controls
                            className="h-full w-full object-contain"
                          />
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 rounded-full border border-cyan-300/30 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                          {item.mediaType === "video" ? (
                            <Film className="h-3 w-3" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          {item.mediaType === "video" ? "Video" : "Photo"}
                        </span>
                        <span className="truncate text-[11px] text-slate-300">
                          {item.file.name}
                        </span>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {(item.file.size / (1024 * 1024)).toFixed(1)} MB
                        </span>
                      </div>

                      <input
                        type="text"
                        maxLength={240}
                        value={item.caption}
                        onChange={(e) =>
                          updateItemCaption(item.id, e.target.value)
                        }
                        placeholder="Caption for this item (optional)..."
                        className="w-full rounded-lg border border-white/10 bg-slate-900/70 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Persistent Drag & Drop / Add More Box */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files.length > 0) {
                  void handleFilesPicked(e.dataTransfer.files);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              className={[
                "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition",
                items.length > 0 ? "p-5" : "p-10",
                isDragging
                  ? "border-cyan-300 bg-cyan-500/15"
                  : "border-cyan-300/25 bg-slate-900/50 hover:border-cyan-300/50 hover:bg-slate-900/75",
              ].join(" ")}
            >
              {items.length === 0 ? (
                <>
                  <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-300 shadow-[0_0_25px_rgba(56,189,248,0.2)]">
                    <CloudUpload className="h-7 w-7" />
                  </div>
                  <p className="text-sm font-semibold text-white">
                    Drag & drop your photos or videos here
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Supports JPG, PNG, WebP (up to 15 MB) and MP4, WebM (up to
                    100 MB)
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-cyan-300/35 bg-cyan-500/15 px-4 py-1.5 text-xs font-semibold text-cyan-100">
                    <ImagePlus className="h-3.5 w-3.5" />
                    Browse Files
                  </span>
                </>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-cyan-100">
                  <ImagePlus className="h-4 w-4 text-cyan-300" />
                  <span className="font-semibold">
                    Drop more photos/videos here or click to add more
                  </span>
                </div>
              )}
            </div>

            {/* Default Caption (used when individual item caption is blank) */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                {items.length > 1
                  ? "Default Caption for Batch (Optional)"
                  : "Caption / Story (Optional)"}
              </label>
              <input
                type="text"
                maxLength={240}
                value={sharedCaption}
                onChange={(e) => setSharedCaption(e.target.value)}
                placeholder="Golden hour over the granite spires..."
                className="w-full rounded-xl border border-white/15 bg-slate-900/70 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
              />
            </div>

            {/* Geolocation Picker + Optional Existing Pin Selector */}
            <div className="space-y-4 border-t border-white/10 pt-5">
              {existingLocations.length > 0 ? (
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-slate-300">
                    Add to an Existing Saved Pin (Optional)
                  </label>
                  <select
                    value={locationState.locationId ?? ""}
                    onChange={(e) => {
                      const chosenId = e.target.value;
                      if (!chosenId) {
                        setLocationState((prev) => ({
                          ...prev,
                          locationId: null,
                        }));
                        return;
                      }
                      const found = existingLocations.find(
                        (loc) => loc.id === chosenId
                      );
                      if (found) {
                        setLocationState({
                          locationId: found.id,
                          name: found.name,
                          country: found.country,
                          geographyType: found.geographyType,
                          visibility: found.visibility,
                          latitude: found.latitude,
                          longitude: found.longitude,
                        });
                        setTaggedUserIds(
                          found.taggedMembers?.map((m) => m.id) ?? []
                        );
                      }
                    }}
                    className="w-full rounded-xl border border-white/15 bg-slate-900/80 px-3 py-2.5 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
                  >
                    <option value="">Create / search a new location pin...</option>
                    {existingLocations.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}, {loc.country} ({loc.photoCount} photos,{" "}
                        {loc.videoCount} videos)
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <LocationPicker
                value={locationState}
                onChange={setLocationState}
              />

              <FamilyTagSelector
                familyMembers={familyMembers}
                ownerId={userId}
                selectedIds={taggedUserIds}
                onChange={setTaggedUserIds}
                visibility={locationState.visibility}
              />
            </div>

            {error ? (
              <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            ) : null}

            <div className="flex items-center justify-end gap-3 pt-2">
              <Link
                href="/"
                className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-semibold text-slate-300 transition hover:bg-white/5 hover:text-white"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/45 bg-gradient-to-r from-cyan-500/30 to-indigo-500/30 px-6 py-2.5 text-sm font-semibold text-white shadow-[0_0_24px_rgba(56,189,248,0.25)] transition hover:border-cyan-300/75 hover:from-cyan-500/45 hover:to-indigo-500/45 disabled:opacity-60"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{uploadStep || "Pinning..."}</span>
                  </>
                ) : (
                  <span>
                    {items.length > 1
                      ? `Pin ${items.length} Items to Globe`
                      : "Pin to Globe"}
                  </span>
                )}
              </button>
            </div>
          </form>
        </GlassPanel>
      </div>
    </main>
  );
}
