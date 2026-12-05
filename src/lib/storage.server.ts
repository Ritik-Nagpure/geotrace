import { createSupabaseAdminClient } from "./supabase/server";
import { getPublicMediaUrl, MEDIA_BUCKET } from "./storage";

export async function createSignedMediaUploadUrl(objectPath: string) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.storage
    .from(MEDIA_BUCKET)
    .createSignedUploadUrl(objectPath);

  if (error || !data) {
    throw new Error(
      error?.message ?? "Failed to create Supabase signed upload URL."
    );
  }

  return {
    signedUrl: data.signedUrl,
    token: data.token,
    path: data.path,
    publicUrl: getPublicMediaUrl(data.path),
  };
}

export async function deleteMediaFromStorage(objectPath: string) {
  const admin = createSupabaseAdminClient();
  const { error } = await admin.storage.from(MEDIA_BUCKET).remove([objectPath]);
  if (error) {
    throw new Error(error.message);
  }
}
