import { Suspense } from "react";
import {
  getFeaturedMediaClusters,
  getLocationsWithMedia,
} from "@/db/queries/locations";
import { getFastLayoutSessionUser } from "@/lib/auth";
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
  const [locations, featuredClusters] = await Promise.all([
    withTimeout(getLocationsWithMedia(viewer), 2500, []),
    withTimeout(getFeaturedMediaClusters(viewer), 2500, []),
  ]);

  return (
    <GeoOrbitShell
      initialLocations={locations}
      featuredClusters={featuredClusters}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <GeoOrbitShell initialLocations={[]} featuredClusters={[]} />
      }
    >
      <HomeDataLoader />
    </Suspense>
  );
}
