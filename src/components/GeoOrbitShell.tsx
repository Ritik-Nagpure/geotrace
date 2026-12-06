"use client";

import { Suspense, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Compass, Globe2, Lock, LogOut, MapPin, Settings, User, Users } from "lucide-react";
import { StarfieldBackdrop } from "@/components/ui/StarfieldBackdrop";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { EarthCanvas } from "@/components/globe/EarthCanvas";
import { LocationSidebar } from "@/components/globe/LocationSidebar";
import { PhotoStacks } from "@/components/media/PhotoStacks";
import { LocationCarousel } from "@/components/media/LocationCarousel";
import { AuthFormPanel } from "@/components/auth/AuthCard";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  backToOrbit,
  setAuthUser,
  setFamilyMembers,
  setLocations,
} from "@/store/globeSlice";
import { getRandomShowcasePins, isShowcaseLocationId } from "@/lib/showcase-pins";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import type {
  FamilyMemberDTO,
  FeaturedClusterCardDTO,
  LocationWithMediaDTO,
} from "@/types/geoorbit";

interface GeoOrbitShellProps {
  initialLocations: LocationWithMediaDTO[];
  featuredClusters: FeaturedClusterCardDTO[][];
  familyMembers?: FamilyMemberDTO[];
}

export function GeoOrbitShell({
  initialLocations,
  featuredClusters,
  familyMembers = [],
}: GeoOrbitShellProps) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { cameraState, selectedLocationId, authState, locations } = useAppSelector(
    (state) => state.globe
  );

  useEffect(() => {
    dispatch(setLocations(initialLocations));
  }, [dispatch, initialLocations]);

  useEffect(() => {
    dispatch(setFamilyMembers(familyMembers));
  }, [dispatch, familyMembers]);

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    if (isSupabaseConfigured()) {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut().catch(() => {});
    }
    dispatch(setAuthUser(null));
    dispatch(setFamilyMembers([]));
    dispatch(setLocations(getRandomShowcasePins()));
    dispatch(backToOrbit());
    router.refresh();
  };

  const isAuthenticated = Boolean(authState.user);
  const displayLocations =
    locations.length > 0 || isAuthenticated ? locations : initialLocations;
  const selectedShowcasePin =
    !isAuthenticated && isShowcaseLocationId(selectedLocationId)
      ? displayLocations.find((l) => l.id === selectedLocationId) ?? null
      : null;
  const showCarousel =
    isAuthenticated &&
    Boolean(selectedLocationId) &&
    cameraState.isZoomed &&
    !cameraState.isTransitioning;

  return (
    <main className="relative min-h-screen w-full overflow-x-hidden bg-[#020612] text-slate-100 lg:h-screen lg:overflow-hidden">
      <StarfieldBackdrop />

      {/* Full-Screen Earth Backdrop (grows to fill entire screen when zoomed; panels float over it) */}
      <div className="fixed inset-0 z-10">
        <EarthCanvas />
      </div>

      {/* Floating Glass UI Overlay (pointer-events-none so center drag/wheel passes straight to Earth) */}
      <div className="pointer-events-none relative z-20 mx-auto flex min-h-screen max-w-[1680px] flex-col gap-4 p-4 lg:grid lg:h-screen lg:grid-cols-[310px_minmax(0,1fr)_370px] lg:gap-5 lg:p-5 xl:grid-cols-[330px_minmax(0,1fr)_400px]">
        {/* Mobile/Tablet Top Bar (hidden on desktop) */}
        <header className="pointer-events-auto flex items-center justify-between lg:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300 backdrop-blur-md">
              <Globe2 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-white">WanderVault</h1>
              <p className="text-[10px] tracking-wider text-cyan-300/75 uppercase">
                Global Media Archive
              </p>
            </div>
          </div>

          {authState.user ? (
            <div className="flex items-center gap-1.5 rounded-full border border-cyan-300/25 bg-slate-950/75 px-3 py-1.5 backdrop-blur-md">
              <Link
                href="/profile"
                title="View Profile"
                className="inline-flex max-w-[100px] items-center gap-1 truncate text-xs font-medium text-cyan-100 hover:text-white"
              >
                <User className="h-3 w-3 shrink-0 text-cyan-300" />
                <span className="truncate">{authState.user.username}</span>
              </Link>
              <Link
                href="/family"
                title="Family Members"
                className="rounded-full bg-white/10 p-1 text-cyan-200 hover:bg-white/20"
              >
                <Users className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/settings"
                title="Settings"
                className="rounded-full bg-white/10 p-1 text-slate-200 hover:bg-white/20"
              >
                <Settings className="h-3.5 w-3.5" />
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                className="rounded-full p-1 text-slate-400 hover:text-white"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="rounded-full border border-cyan-300/30 bg-cyan-500/15 px-3.5 py-1.5 text-xs font-semibold text-cyan-100 backdrop-blur-md"
            >
              Sign In
            </Link>
          )}
        </header>

        {/* LEFT FLOATING PANEL: Virtualized Location List (logged in) OR Info Card (logged out) */}
        <aside className="order-2 flex flex-col lg:order-1 lg:h-full lg:min-h-0">
          <AnimatePresence mode="wait">
            {isAuthenticated ? (
              <motion.div
                key="sidebar-unlocked"
                initial={{ opacity: 0, x: -18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -18 }}
                transition={{ duration: 0.28, ease: "easeOut" }}
                className="pointer-events-auto h-full w-full"
              >
                <LocationSidebar />
              </motion.div>
            ) : (
              <motion.div
                key="sidebar-locked"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.26, ease: "easeOut" }}
                className="pointer-events-auto"
              >
                <GlassPanel glow className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center gap-2.5 pb-4">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300 shadow-[0_0_20px_rgba(56,189,248,0.25)]">
                        <Globe2 className="h-5 w-5" />
                      </div>
                      <div>
                        <h1 className="text-lg font-bold tracking-tight text-white">
                          WanderVault
                        </h1>
                        <p className="text-[10px] tracking-wider text-cyan-300/75 uppercase">
                          Global Media Archive
                        </p>
                      </div>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-300">
                      Explore Earth in 3D orbit and anchor your travel photos
                      and videos to real-world coordinates.
                    </p>

                    <div className="mt-5 rounded-xl border border-dashed border-cyan-300/25 bg-slate-900/50 p-4">
                      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-cyan-200">
                        <Lock className="h-3.5 w-3.5" />
                        <span>Location Explorer Locked</span>
                      </div>
                      <p className="hidden text-[11px] leading-relaxed text-slate-400 lg:block">
                        Sign in on the right panel to view the grouped location
                        list, upload media, and inspect pinned Polaroid stacks.
                      </p>
                      <p className="text-[11px] leading-relaxed text-slate-400 lg:hidden">
                        Navigate to{" "}
                        <Link
                          href="/login"
                          className="font-semibold text-cyan-300 underline"
                        >
                          Sign In
                        </Link>{" "}
                        to view your grouped location list, upload media, and
                        inspect pinned Polaroid stacks.
                      </p>
                    </div>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4 text-[11px] text-slate-400">
                    <span>Random Earth Previews</span>
                    <span className="font-mono text-cyan-300">
                      {displayLocations.length} pins
                    </span>
                  </div>
                </GlassPanel>
              </motion.div>
            )}
          </AnimatePresence>
        </aside>

        {/* CENTER OPEN SPACE: Transparent on desktop so full-screen Earth receives drag & wheel directly */}
        <section className="relative order-1 h-[54vh] min-h-[360px] w-full lg:order-2 lg:h-full">
          {isAuthenticated || cameraState.isZoomed ? (
            <button
              type="button"
              onClick={() => dispatch(backToOrbit())}
              title={
                cameraState.isZoomed
                  ? "Return to Earth Orbit"
                  : "WanderVault Telemetry Active"
              }
              className="pointer-events-auto absolute bottom-3 left-3 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-indigo-400/35 bg-indigo-500/20 text-cyan-200 shadow-[0_0_20px_rgba(99,102,241,0.35)] backdrop-blur-md transition hover:scale-105 hover:border-cyan-300/60 hover:bg-cyan-500/25"
            >
              {cameraState.isZoomed ? (
                <Compass className="h-5 w-5" />
              ) : (
                <MapPin className="h-5 w-5" />
              )}
            </button>
          ) : null}

          {selectedShowcasePin ? (
            <div className="pointer-events-auto absolute top-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-3 rounded-full border border-cyan-300/30 bg-slate-950/85 px-4 py-1.5 text-xs text-slate-200 shadow-lg backdrop-blur-md">
              <span className="font-semibold text-cyan-200">
                {selectedShowcasePin.name}, {selectedShowcasePin.country}
              </span>
              <span className="hidden text-slate-400 sm:inline">
                • Sign in to view & pin family memories
              </span>
              <button
                type="button"
                onClick={() => dispatch(backToOrbit())}
                className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white hover:bg-white/20"
              >
                Orbit
              </button>
            </div>
          ) : null}
        </section>

        {/* RIGHT FLOATING PANEL: Desktop-only Sign In/Up div when logged out; PhotoStacks/Carousel when logged in */}
        <section
          className={[
            "order-3 flex-col justify-center lg:h-full lg:min-h-0",
            !isAuthenticated ? "hidden lg:flex" : "flex",
          ].join(" ")}
        >
          {authState.user ? (
            <div className="pointer-events-auto mb-3 hidden items-center justify-end lg:flex">
              <div className="flex items-center gap-2 rounded-full border border-cyan-300/25 bg-slate-950/75 px-3.5 py-1.5 backdrop-blur-md">
                <Link
                  href="/profile"
                  title="Open Profile"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-100 transition hover:text-white"
                >
                  <User className="h-3.5 w-3.5 text-cyan-300" />
                  <span>{authState.user.username}</span>
                </Link>
                <Link
                  href="/family"
                  title="Family Section"
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-white/20"
                >
                  <Users className="h-3 w-3 text-cyan-300" />
                  Family
                </Link>
                <Link
                  href="/settings"
                  title="Account & Orbit Settings"
                  className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-200 transition hover:bg-white/20"
                >
                  <Settings className="h-3 w-3 text-cyan-300" />
                  Settings
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  title="Sign out"
                  className="rounded-full p-1 text-slate-400 transition hover:bg-white/10 hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : null}

          <div className="flex flex-1 items-center justify-center lg:min-h-0">
            <AnimatePresence mode="wait">
              {!isAuthenticated ? (
                <motion.div
                  key="auth-right-panel"
                  initial={{ opacity: 0, x: 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 18 }}
                  transition={{ duration: 0.28, ease: "easeOut" }}
                  className="pointer-events-auto w-full"
                >
                  <Suspense fallback={null}>
                    <AuthFormPanel embedded />
                  </Suspense>
                </motion.div>
              ) : showCarousel ? (
                <div className="pointer-events-auto w-full">
                  <LocationCarousel key={`carousel-${selectedLocationId}`} />
                </div>
              ) : !cameraState.isZoomed ? (
                <div className="pointer-events-auto">
                  <PhotoStacks key="idle-stacks" clusters={featuredClusters} />
                </div>
              ) : null}
            </AnimatePresence>
          </div>
        </section>
      </div>
    </main>
  );
}
