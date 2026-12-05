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
  Sparkles,
  X,
} from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { StarfieldBackdrop } from "@/components/ui/StarfieldBackdrop";
import {
  LocationPicker,
  type SelectedLocationFormState,
} from "@/components/upload/LocationPicker";
import {
  inferMediaTypeFromMime,
  uploadFileDirectToSupabase,
  uploadFileWithSignedUrl,
} from "@/lib/storage";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { createMediaPinAction } from "@/actions/media";
import type { LocationWithMediaDTO } from "@/types/geoorbit";

interface MediaUploaderProps {
  userId: string;
  prefilledLocation?: LocationWithMediaDTO | null;
}

export function MediaUploader({
  userId,
  prefilledLocation,
}: MediaUploaderProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [mediaType, setMediaType] = useState<"photo" | "video" | null>(null);
  const [caption, setCaption] = useState("");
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
            latitude: prefilledLocation.latitude,
            longitude: prefilledLocation.longitude,
          }
        : {
            locationId: null,
            name: "",
            country: "",
            geographyType: "mountain",
            latitude: 45.9766,
            longitude: 7.6585,
          }
  );

  const handleFilePicked = async (file: File) => {
    setError(null);
    setExifNotice(null);

    const inferred = inferMediaTypeFromMime(file.type);
    if (!inferred) {
      setError("Unsupported file type. Please select JPG, PNG, WebP, MP4, or WebM.");
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }

    setSelectedFile(file);
    setMediaType(inferred);
    setPreviewUrl(URL.createObjectURL(file));

    // Attempt client-side EXIF GPS extraction for photos
    if (inferred === "photo" && !prefilledLocation) {
      try {
        const gps = await exifr.gps(file);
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
            `GPS coordinates extracted from EXIF (${lat.toFixed(3)}°, ${lng.toFixed(3)}°)`
          );

          // Best-effort reverse geocode for country/name
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${lat}&lon=${lng}`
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
        }
      } catch {
        // Photo has no EXIF GPS metadata; user can pick manually.
      }
    }
  };

  const clearSelectedFile = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setMediaType(null);
    setExifNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedFile || !mediaType) {
      setError("Please select a photo or video to upload.");
      return;
    }

    if (!locationState.name.trim() || !locationState.country.trim()) {
      setError("Please specify a location name and country.");
      return;
    }

    setIsSubmitting(true);
    try {
      setUploadStep("Preparing secure upload...");
      let uploadedUrl = "";

      const signedRes = await fetch("/api/storage/signed-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: selectedFile.name,
          mimeType: selectedFile.type,
          fileSize: selectedFile.size,
        }),
      }).catch(() => null);

      if (signedRes?.ok) {
        const signedData = (await signedRes.json()) as {
          path: string;
          token: string;
        };
        setUploadStep("Uploading media to Supabase Storage...");
        try {
          uploadedUrl = await uploadFileWithSignedUrl({
            file: selectedFile,
            objectPath: signedData.path,
            token: signedData.token,
          });
        } catch {
          uploadedUrl = "";
        }
      }

      if (!uploadedUrl && isSupabaseConfigured()) {
        setUploadStep("Uploading media via Supabase SDK...");
        try {
          uploadedUrl = await uploadFileDirectToSupabase({
            file: selectedFile,
            userId,
            mediaType,
          });
        } catch {
          uploadedUrl = "";
        }
      }

      if (!uploadedUrl) {
        setUploadStep("Storing media securely in WanderVault...");
        const formData = new FormData();
        formData.append("file", selectedFile);

        const fallbackRes = await fetch("/api/media/upload", {
          method: "POST",
          body: formData,
        });
        const fallbackJson = (await fallbackRes.json()) as {
          url?: string;
          error?: string;
        };

        if (!fallbackRes.ok || !fallbackJson.url) {
          throw new Error(
            fallbackJson.error || "Failed to store media file."
          );
        }
        uploadedUrl = fallbackJson.url;
      }

      setUploadStep("Pinning coordinate to WanderVault...");
      const result = await createMediaPinAction({
        locationId: locationState.locationId,
        name: locationState.name,
        country: locationState.country,
        geographyType: locationState.geographyType,
        latitude: locationState.latitude,
        longitude: locationState.longitude,
        type: mediaType,
        url: uploadedUrl,
        thumbnailUrl: mediaType === "photo" ? uploadedUrl : null,
        caption: caption.trim() || null,
      });

      if (!result.success) {
        setError(result.error);
        return;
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
              Drop a high-res photo or video, auto-detect GPS EXIF metadata, and
              anchor it to a real-world coordinate on the 3D globe.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Drag & Drop Uploader */}
            {!selectedFile ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  const file = e.dataTransfer.files[0];
                  if (file) void handleFilePicked(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={[
                  "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition",
                  isDragging
                    ? "border-cyan-300 bg-cyan-500/15"
                    : "border-cyan-300/25 bg-slate-900/50 hover:border-cyan-300/50 hover:bg-slate-900/75",
                ].join(" ")}
              >
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/30 bg-cyan-500/10 text-cyan-300 shadow-[0_0_25px_rgba(56,189,248,0.2)]">
                  <CloudUpload className="h-7 w-7" />
                </div>
                <p className="text-sm font-semibold text-white">
                  Drag & drop your photo or video here
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Supports JPG, PNG, WebP (up to 15 MB) and MP4, WebM (up to 100 MB)
                </p>
                <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-cyan-300/35 bg-cyan-500/15 px-4 py-1.5 text-xs font-semibold text-cyan-100">
                  <ImagePlus className="h-3.5 w-3.5" />
                  Browse Files
                </span>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFilePicked(file);
                  }}
                  className="hidden"
                />
              </div>
            ) : (
              <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-slate-950/80 p-4">
                <button
                  type="button"
                  onClick={clearSelectedFile}
                  aria-label="Remove selected file"
                  className="absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-slate-900/90 text-slate-200 transition hover:bg-rose-500/30 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>

                <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                  <div className="relative h-44 w-full shrink-0 overflow-hidden rounded-xl border border-white/10 bg-black sm:w-56">
                    {mediaType === "photo" && previewUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={previewUrl}
                        alt="Upload preview"
                        className="h-full w-full object-cover"
                      />
                    ) : previewUrl ? (
                      <video
                        src={previewUrl}
                        controls
                        className="h-full w-full object-contain"
                      />
                    ) : null}
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/30 bg-cyan-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-200">
                      {mediaType === "video" ? (
                        <Film className="h-3 w-3" />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" />
                      )}
                      <span>
                        {mediaType === "video" ? "Video Ready" : "Photo Ready"}
                      </span>
                    </div>
                    <p className="truncate text-sm font-semibold text-white">
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-slate-400">
                      {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                    </p>

                    {exifNotice ? (
                      <div className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1 text-[11px] text-emerald-200">
                        <Sparkles className="h-3 w-3" />
                        <span>{exifNotice}</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            )}

            {/* Caption */}
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Caption / Story (Optional)
              </label>
              <input
                type="text"
                maxLength={240}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Golden hour over the granite spires..."
                className="w-full rounded-xl border border-white/15 bg-slate-900/70 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
              />
            </div>

            {/* Geolocation Picker */}
            <div className="border-t border-white/10 pt-5">
              <LocationPicker
                value={locationState}
                onChange={setLocationState}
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
                  <span>Pin to Globe</span>
                )}
              </button>
            </div>
          </form>
        </GlassPanel>
      </div>
    </main>
  );
}
