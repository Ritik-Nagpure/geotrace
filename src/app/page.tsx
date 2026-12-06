import { Suspense } from "react";
import { getFamilyForUser } from "@/db/queries/family";
import {
  getFeaturedMediaClusters,
  getLocationsWithMedia,
} from "@/db/queries/locations";
import { getFastLayoutSessionUser } from "@/lib/auth";
import { getRandomShowcasePins } from "@/lib/showcase-pins";
import { GeoOrbitShell } from "@/components/GeoOrbitShell";

export const dynamic = "force-dynamic";

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

async function HomeDataLoader() {
  const viewer = await getFastLayoutSessionUser();

  if (!viewer) {
    return (
      <GeoOrbitShell
        initialLocations={getRandomShowcasePins()}
        featuredClusters={[]}
        familyMembers={[]}
      />
    );
  }

  const [locations, featuredClusters, family] = await Promise.all([
    withTimeout(getLocationsWithMedia(viewer), 2500, []),
    withTimeout(getFeaturedMediaClusters(viewer), 2500, []),
    withTimeout(getFamilyForUser(viewer.id), 2500, null),
  ]);

  return (
    <GeoOrbitShell
      initialLocations={locations}
      featuredClusters={featuredClusters}
      familyMembers={family?.members ?? []}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <GeoOrbitShell
          initialLocations={[]}
          featuredClusters={[]}
          familyMembers={[]}
        />
      }
    >
      <HomeDataLoader />
    </Suspense>
  );
}
