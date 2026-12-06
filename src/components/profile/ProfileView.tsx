"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  Film,
  Image as ImageIcon,
  Loader2,
  Lock,
  MapPin,
  Settings,
  Shield,
  User,
  Users,
} from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { StarfieldBackdrop } from "@/components/ui/StarfieldBackdrop";
import { updateProfileAction } from "@/actions/profile";
import { useAppDispatch } from "@/store/hooks";
import { setAuthUser } from "@/store/globeSlice";
import type {
  AuthUserSummary,
  FamilyInfoDTO,
  LocationWithMediaDTO,
} from "@/types/geoorbit";

interface ProfileViewProps {
  currentUser: AuthUserSummary;
  family: FamilyInfoDTO | null;
  myLocations: LocationWithMediaDTO[];
}

export function ProfileView({
  currentUser,
  family,
  myLocations,
}: ProfileViewProps) {
  const router = useRouter();
  const dispatch = useAppDispatch();

  const [username, setUsername] = useState(currentUser.username);
  const [avatarUrl, setAvatarUrl] = useState(currentUser.avatarUrl ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const totalPhotos = myLocations.reduce((acc, l) => acc + l.photoCount, 0);
  const totalVideos = myLocations.reduce((acc, l) => acc + l.videoCount, 0);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsSaving(true);
    try {
      const res = await updateProfileAction({
        username,
        avatarUrl: avatarUrl || null,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      dispatch(setAuthUser(res.user));
      setNotice("Profile updated successfully.");
      router.refresh();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <main className="relative min-h-screen px-4 py-10 text-slate-100">
      <StarfieldBackdrop />

      <div className="relative z-10 mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-slate-950/70 px-4 py-2 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:border-cyan-300/45 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Earth</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/family"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/70 px-3.5 py-2 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:border-cyan-300/45 hover:text-white"
            >
              <Users className="h-3.5 w-3.5 text-cyan-300" />
              <span>Family</span>
            </Link>
            <Link
              href="/settings"
              className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/30 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-100 backdrop-blur-md transition hover:bg-cyan-500/25"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Settings</span>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.1fr_0.9fr]">
          {/* Edit Profile Card */}
          <GlassPanel glow className="p-6">
            <div className="mb-5 flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarUrl}
                    alt={username}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="h-7 w-7" />
                )}
              </div>
              <div className="min-w-0">
                <h1 className="truncate text-xl font-bold text-white">
                  {currentUser.username}
                </h1>
                <p className="truncate text-xs text-slate-400">
                  {currentUser.email}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full border border-cyan-300/30 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-200">
                    {currentUser.role === "admin" ? (
                      <>
                        <Shield className="h-3 w-3 text-amber-300" />
                        Family Admin
                      </>
                    ) : (
                      <>
                        <User className="h-3 w-3" />
                        Explorer
                      </>
                    )}
                  </span>
                  {family ? (
                    <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] text-slate-300">
                      {family.name}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Explorer Display Name
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  minLength={2}
                  maxLength={40}
                  required
                  className="w-full rounded-xl border border-white/15 bg-slate-900/70 px-3.5 py-2.5 text-sm text-white focus:border-cyan-400/60 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Avatar Image URL (Optional)
                </label>
                <div className="relative">
                  <ImageIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="url"
                    value={avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-white/15 bg-slate-900/70 py-2.5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                  />
                </div>
              </div>

              {error ? (
                <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                  {error}
                </div>
              ) : null}

              {notice ? (
                <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
                  {notice}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={isSaving}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-300/40 bg-gradient-to-r from-cyan-500/30 to-indigo-500/30 py-2.5 text-sm font-semibold text-white transition hover:border-cyan-300/70 disabled:opacity-60"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving Profile...</span>
                  </>
                ) : (
                  <span>Save Profile</span>
                )}
              </button>
            </form>
          </GlassPanel>

          {/* Stats & My Pinned Locations */}
          <GlassPanel glow className="flex flex-col p-6">
            <h2 className="mb-4 text-sm font-bold text-white">
              Your Archive Stats
            </h2>

            <div className="mb-5 grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl border border-white/10 bg-slate-900/60 p-3">
                <MapPin className="mx-auto mb-1 h-4 w-4 text-cyan-300" />
                <p className="text-lg font-bold text-white">
                  {myLocations.length}
                </p>
                <p className="text-[11px] text-slate-400">Pins</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/60 p-3">
                <Camera className="mx-auto mb-1 h-4 w-4 text-emerald-300" />
                <p className="text-lg font-bold text-white">{totalPhotos}</p>
                <p className="text-[11px] text-slate-400">Photos</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-900/60 p-3">
                <Film className="mx-auto mb-1 h-4 w-4 text-indigo-300" />
                <p className="text-lg font-bold text-white">{totalVideos}</p>
                <p className="text-[11px] text-slate-400">Videos</p>
              </div>
            </div>

            <div className="flex items-center justify-between pb-2">
              <h3 className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                Accessible Pins
              </h3>
              <Link
                href="/upload"
                className="text-xs font-semibold text-cyan-300 hover:underline"
              >
                + Add Media
              </Link>
            </div>

            <div className="custom-scrollbar max-h-60 flex-1 space-y-2 overflow-y-auto pr-1">
              {myLocations.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-slate-400">
                  No pins yet. Upload your first photo or video!
                </p>
              ) : (
                myLocations.map((loc) => (
                  <Link
                    key={loc.id}
                    href={`/upload?locationId=${encodeURIComponent(loc.id)}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-900/50 px-3 py-2.5 text-xs transition hover:border-cyan-300/35 hover:bg-white/5"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">
                        {loc.name}
                      </p>
                      <p className="truncate text-[11px] text-slate-400">
                        {loc.country} • {loc.mediaCount} items
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-slate-800/80 px-2 py-0.5 text-[10px] text-slate-300">
                      {loc.visibility === "private" ? (
                        <Lock className="h-2.5 w-2.5 text-amber-300" />
                      ) : (
                        <Users className="h-2.5 w-2.5 text-cyan-300" />
                      )}
                      {loc.visibility}
                    </span>
                  </Link>
                ))
              )}
            </div>
          </GlassPanel>
        </div>
      </div>
    </main>
  );
}
