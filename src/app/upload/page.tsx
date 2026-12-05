import { redirect } from "next/navigation";
import { getLocationByIdWithMedia } from "@/db/queries/locations";
import { getServerSessionUser } from "@/lib/auth";
import { MediaUploader } from "@/components/upload/MediaUploader";

export const dynamic = "force-dynamic";

interface UploadPageProps {
  searchParams: Promise<{ locationId?: string }>;
}

export default async function UploadPage({ searchParams }: UploadPageProps) {
  const user = await getServerSessionUser();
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
