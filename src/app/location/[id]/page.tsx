import Link from "next/link";
import { redirect } from "next/navigation";
import { Compass } from "lucide-react";
import { getFamilyForUser } from "@/db/queries/family";
import { getLocationByIdWithMedia } from "@/db/queries/locations";
import { getServerSessionUser } from "@/lib/auth";
import { LocationGalleryView } from "@/components/media/LocationGalleryView";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { StarfieldBackdrop } from "@/components/ui/StarfieldBackdrop";

export const dynamic = "force-dynamic";

interface LocationPageProps {
  params: Promise<{ id: string }>;
}

export default async function LocationPage({ params }: LocationPageProps) {
  const { id } = await params;
  const user = await getServerSessionUser();
  if (!user) {
    redirect(`/login?next=/location/${encodeURIComponent(id)}`);
  }

  const [location, family] = await Promise.all([
    getLocationByIdWithMedia(id, user),
    getFamilyForUser(user.id),
  ]);

  if (!location) {
    return (
      <main className="relative flex min-h-screen items-center justify-center px-4 text-slate-100">
        <StarfieldBackdrop />
        <GlassPanel glow className="relative z-10 max-w-md space-y-4 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-300/35 bg-cyan-500/15 text-cyan-300">
            <Compass className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-white">Location Not Found</h1>
          <p className="text-xs text-slate-400">
            This pin was deleted or you do not have access to view it.
          </p>
          <Link
            href="/"
            className="inline-block rounded-full border border-cyan-300/35 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25"
          >
            Back to Earth
          </Link>
        </GlassPanel>
      </main>
    );
  }

  return (
    <LocationGalleryView
      initialLocation={location}
      currentUser={user}
      familyMembers={family?.members ?? []}
    />
  );
}
