"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Compass,
  KeyRound,
  Loader2,
  Shield,
  Terminal,
  User,
  Users,
} from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { StarfieldBackdrop } from "@/components/ui/StarfieldBackdrop";
import { updatePasswordAction } from "@/actions/profile";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { setAutoRotate, setGroupByMode } from "@/store/globeSlice";
import type { AuthUserSummary } from "@/types/geoorbit";

interface SettingsViewProps {
  currentUser: AuthUserSummary;
}

export function SettingsView({ currentUser }: SettingsViewProps) {
  const dispatch = useAppDispatch();
  const { autoRotate, groupByMode } = useAppSelector((state) => state.globe);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [isUpdatingPwd, setIsUpdatingPwd] = useState(false);
  const [pwdError, setPwdError] = useState<string | null>(null);
  const [pwdNotice, setPwdNotice] = useState<string | null>(null);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdError(null);
    setPwdNotice(null);
    setIsUpdatingPwd(true);
    try {
      const res = await updatePasswordAction({
        currentPassword,
        newPassword,
      });
      if (!res.success) {
        setPwdError(res.error);
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setPwdNotice("Password updated successfully.");
    } finally {
      setIsUpdatingPwd(false);
    }
  };

  return (
    <main className="relative min-h-screen px-4 py-10 text-slate-100">
      <StarfieldBackdrop />

      <div className="relative z-10 mx-auto max-w-3xl space-y-6">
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
              href="/profile"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/70 px-3.5 py-2 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:border-cyan-300/45 hover:text-white"
            >
              <User className="h-3.5 w-3.5 text-cyan-300" />
              <span>Profile</span>
            </Link>
            <Link
              href="/family"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/70 px-3.5 py-2 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:border-cyan-300/45 hover:text-white"
            >
              <Users className="h-3.5 w-3.5 text-cyan-300" />
              <span>Family</span>
            </Link>
          </div>
        </div>

        <GlassPanel glow className="space-y-6 p-6 sm:p-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Account & Orbit Settings
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              Configure Earth orbital preferences, manage security, and access
              family controls for {currentUser.email}.
            </p>
          </div>

          {/* Orbit Preferences */}
          <div className="space-y-3 rounded-2xl border border-white/10 bg-slate-900/55 p-5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <Compass className="h-4 w-4 text-cyan-300" />
              <span>Globe & Explorer Preferences</span>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-white/5 pt-3">
              <div>
                <p className="text-xs font-semibold text-slate-200">
                  Auto-Rotate Earth in Orbit
                </p>
                <p className="text-[11px] text-slate-400">
                  Gently spin the globe when no location pin is selected.
                </p>
              </div>
              <button
                type="button"
                onClick={() => dispatch(setAutoRotate(!autoRotate))}
                aria-label="Toggle auto-rotate Earth"
                className="relative inline-flex h-6 w-11 items-center rounded-full border border-cyan-300/30 bg-slate-800 p-0.5 transition"
              >
                <span
                  className={[
                    "h-4 w-4 rounded-full bg-cyan-300 transition-transform",
                    autoRotate ? "translate-x-5" : "translate-x-0",
                  ].join(" ")}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-white/5 pt-3">
              <div>
                <p className="text-xs font-semibold text-slate-200">
                  Default Location Grouping
                </p>
                <p className="text-[11px] text-slate-400">
                  Choose whether the sidebar groups pins by Geography or Country.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-slate-950/70 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => dispatch(setGroupByMode("geography"))}
                  className={[
                    "rounded-md px-2.5 py-1 font-medium transition",
                    groupByMode === "geography"
                      ? "bg-cyan-500/20 text-cyan-100"
                      : "text-slate-400 hover:text-white",
                  ].join(" ")}
                >
                  Geography
                </button>
                <button
                  type="button"
                  onClick={() => dispatch(setGroupByMode("country"))}
                  className={[
                    "rounded-md px-2.5 py-1 font-medium transition",
                    groupByMode === "country"
                      ? "bg-cyan-500/20 text-cyan-100"
                      : "text-slate-400 hover:text-white",
                  ].join(" ")}
                >
                  Country
                </button>
              </div>
            </div>
          </div>

          {/* Family Management Shortcut */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-cyan-300/20 bg-cyan-500/5 p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/30 bg-cyan-500/15 text-cyan-300">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">
                  Family & Admin Management
                </p>
                <p className="text-xs text-slate-400">
                  Add family members or view shared family access.
                </p>
              </div>
            </div>
            <Link
              href="/family"
              className="rounded-xl border border-cyan-300/35 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/25"
            >
              Open Family Section
            </Link>
          </div>

          {currentUser.role === "admin" ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-300/20 bg-indigo-500/5 p-5">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-300/30 bg-indigo-500/15 text-indigo-300">
                  <Terminal className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    Centralized Production Logs
                  </p>
                  <p className="text-xs text-slate-400">
                    Inspect structured auth, API, upload, and runtime error logs.
                  </p>
                </div>
              </div>
              <Link
                href="/logs"
                className="rounded-xl border border-indigo-300/35 bg-indigo-500/15 px-4 py-2 text-xs font-semibold text-indigo-100 transition hover:bg-indigo-500/25"
              >
                Open Production Logs
              </Link>
            </div>
          ) : null}

          {/* Password Change */}
          <form
            onSubmit={handlePasswordSubmit}
            className="space-y-4 rounded-2xl border border-white/10 bg-slate-900/55 p-5"
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-white">
              <KeyRound className="h-4 w-4 text-cyan-300" />
              <span>Change Password</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                required
                className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (6+ chars)"
                minLength={6}
                required
                className="w-full rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
              />
            </div>

            {pwdError ? (
              <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
                {pwdError}
              </div>
            ) : null}

            {pwdNotice ? (
              <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs text-emerald-200">
                {pwdNotice}
              </div>
            ) : null}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isUpdatingPwd}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:border-cyan-300/45 hover:bg-cyan-500/20 disabled:opacity-60"
              >
                {isUpdatingPwd ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : null}
                <span>Update Password</span>
              </button>
            </div>
          </form>
        </GlassPanel>
      </div>
    </main>
  );
}
