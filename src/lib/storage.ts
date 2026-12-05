import { createSupabaseBrowserClient } from "./supabase/client";

export const MEDIA_BUCKET =
  process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "travel-media";

export const ALLOWED_IMAGE_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export const ALLOWED_VIDEO_MIME_TYPES = [
  "video/mp4",
  "video/webm",
] as const;

export const MAX_IMAGE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_VIDEO_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB

export function inferMediaTypeFromMime(
  mimeType: string
): "photo" | "video" | null {
  if ((ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return "photo";
  }
  if ((ALLOWED_VIDEO_MIME_TYPES as readonly string[]).includes(mimeType)) {
    return "video";
  }
  return null;
}

export function buildStorageObjectPath(
  userId: string,
  fileName: string,
  mediaType: "photo" | "video"
): string {
  const sanitizedName = fileName
    .toLowerCase()
    .replace(/[^a-z0-9.\-_]/g, "-")
    .replace(/-+/g, "-");
  const timestamp = Date.now();
  const folder = mediaType === "photo" ? "photos" : "videos";
  return `${userId}/${folder}/${timestamp}-${sanitizedName}`;
}

export function getPublicMediaUrl(objectPath: string): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    return objectPath;
  }
  return `${supabaseUrl}/storage/v1/object/public/${MEDIA_BUCKET}/${objectPath}`;
}

export async function uploadFileWithSignedUrl(params: {
  file: File;
  objectPath: string;
  token: string;
}): Promise<string> {
  const supabase = createSupabaseBrowserClient();
  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .uploadToSignedUrl(params.objectPath, params.token, params.file, {
      contentType: params.file.type,
      upsert: false,
    });

  if (error) {
    throw new Error(error.message || "Failed to upload file to Supabase.");
  }

  return getPublicMediaUrl(params.objectPath);
}

export async function uploadFileDirectToSupabase(params: {
  file: File;
  userId: string;
  mediaType: "photo" | "video";
}): Promise<string> {
  const supabase = createSupabaseBrowserClient();
  const objectPath = buildStorageObjectPath(
    params.userId,
    params.file.name,
    params.mediaType
  );

  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(objectPath, params.file, {
      cacheControl: "3600",
      contentType: params.file.type,
      upsert: false,
    });

  if (error) {
    throw new Error(error.message || "Failed to upload media file.");
  }

  return getPublicMediaUrl(objectPath);
}
