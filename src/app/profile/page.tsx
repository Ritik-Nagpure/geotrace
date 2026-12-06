import { redirect } from "next/navigation";
import { getFamilyForUser } from "@/db/queries/family";
import { getLocationsWithMedia } from "@/db/queries/locations";
import { getServerSessionUser } from "@/lib/auth";
import { ProfileView } from "@/components/profile/ProfileView";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const user = await getServerSessionUser();
  if (!user) {
    redirect("/login?next=/profile");
  }

  const [family, locations] = await Promise.all([
    getFamilyForUser(user.id),
    getLocationsWithMedia(user),
  ]);

  return (
    <ProfileView
      currentUser={user}
      family={family}
      myLocations={locations}
    />
  );
}
