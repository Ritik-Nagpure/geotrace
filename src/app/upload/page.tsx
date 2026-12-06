import { redirect } from "next/navigation";
import { getFamilyForUser } from "@/db/queries/family";
import {
  getLocationByIdWithMedia,
  getLocationsWithMedia,
} from "@/db/queries/locations";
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
  const [prefilledLocation, existingLocations, family] = await Promise.all([
    params.locationId ? getLocationByIdWithMedia(params.locationId, user) : null,
    getLocationsWithMedia(user),
    getFamilyForUser(user.id),
  ]);

  return (
    <MediaUploader
      userId={user.id}
      prefilledLocation={prefilledLocation}
      existingLocations={existingLocations}
      familyMembers={family?.members ?? []}
    />
  );
}
