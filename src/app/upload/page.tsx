import { redirect } from "next/navigation";
import { getLocationByIdWithMedia } from "@/db/queries/locations";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MediaUploader } from "@/components/upload/MediaUploader";

export const dynamic = "force-dynamic";

interface UploadPageProps {
  searchParams: Promise<{ locationId?: string }>;
}

export default async function UploadPage({ searchParams }: UploadPageProps) {
  if (!isSupabaseConfigured()) {
    redirect("/login?next=/upload");
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/upload");
  }

  const params = await searchParams;
  const prefilledLocation = params.locationId
    ? await getLocationByIdWithMedia(params.locationId)
    : null;

  return (
    <MediaUploader userId={user.id} prefilledLocation={prefilledLocation} />
  );
}
