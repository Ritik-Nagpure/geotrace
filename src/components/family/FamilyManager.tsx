"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Loader2,
  Lock,
  Mail,
  Shield,
  Trash2,
  User,
  UserPlus,
  Users,
} from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { StarfieldBackdrop } from "@/components/ui/StarfieldBackdrop";
import {
  addFamilyMemberAction,
  createFamilyAction,
  removeFamilyMemberAction,
} from "@/actions/family";
import type { AuthUserSummary, FamilyInfoDTO } from "@/types/geoorbit";

interface FamilyManagerProps {
  currentUser: AuthUserSummary;
  family: FamilyInfoDTO | null;
}

export function FamilyManager({ currentUser, family }: FamilyManagerProps) {
  const router = useRouter();

  const [familyName, setFamilyName] = useState("");
  const [memberName, setMemberName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [memberPassword, setMemberPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const isAdmin = currentUser.role === "admin";

  const handleCreateFamily = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsLoading(true);
    try {
      const res = await createFamilyAction(familyName);
      if (!res.success) {
        setError(res.error);
        return;
      }
      setFamilyName("");
      setNotice("Family created! You are now the Family Admin.");
      router.refresh();
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setIsLoading(true);
    try {
      const res = await addFamilyMemberAction({
        username: memberName,
        email: memberEmail,
        password: memberPassword,
      });
      if (!res.success) {
        setError(res.error);
        return;
      }
      setNotice(
        `Added ${memberName} (${memberEmail}). They can now sign in with that email & password to view and share Family pins.`
      );
      setMemberName("");
      setMemberEmail("");
      setMemberPassword("");
      router.refresh();
    } finally {
      setIsLoading(false);
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    setError(null);
    setNotice(null);
    setRemovingId(memberId);
    try {
      const res = await removeFamilyMemberAction(memberId);
      if (!res.success) {
        setError(res.error);
        return;
      }
      router.refresh();
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <main className="relative min-h-screen px-4 py-10 text-slate-100">
      <StarfieldBackdrop />

      <div className="relative z-10 mx-auto max-w-3xl space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-slate-950/70 px-4 py-2 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:border-cyan-300/45 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Earth</span>
          </Link>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/25 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-200">
            {isAdmin ? (
              <>
                <Shield className="h-3.5 w-3.5 text-amber-300" />
                <span>Family Admin</span>
              </>
            ) : (
              <>
                <Users className="h-3.5 w-3.5" />
                <span>Family Explorer</span>
              </>
            )}
          </span>
        </div>

        <GlassPanel glow className="p-6 sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                {family ? family.name : "Family Section"}
              </h1>
              <p className="mt-1 text-xs text-slate-400">
                Family members can see shared{" "}
                <span className="text-cyan-300">Family</span> pins they are
                tagged on, while <span className="text-amber-300">Private</span>{" "}
                pins remain visible only to their creator.
              </p>
            </div>
          </div>

          {error ? (
            <div className="mb-4 rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          ) : null}

          {notice ? (
            <div className="mb-4 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs text-emerald-200">
              {notice}
            </div>
          ) : null}

          {!family ? (
            <form
              onSubmit={handleCreateFamily}
              className="space-y-4 rounded-2xl border border-dashed border-cyan-300/25 bg-slate-900/50 p-6"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Shield className="h-4 w-4 text-amber-300" />
                <span>Create Your Family (Become Admin)</span>
              </div>
              <p className="text-xs text-slate-400">
                Start a shared family space so you can add family members and
                share travel pins across your family.
              </p>

              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  type="text"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  placeholder="e.g., Nagpure Family"
                  required
                  className="flex-1 rounded-xl border border-white/15 bg-slate-950/70 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-cyan-300/40 bg-gradient-to-r from-cyan-500/30 to-indigo-500/30 px-5 py-2.5 text-xs font-semibold text-white transition hover:border-cyan-300/70 disabled:opacity-60"
                >
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Users className="h-4 w-4" />
                  )}
                  <span>Create Family</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              {/* Admin-only Add Family Member Form */}
              {isAdmin ? (
                <form
                  onSubmit={handleAddMember}
                  className="space-y-4 rounded-2xl border border-cyan-300/20 bg-slate-900/60 p-5"
                >
                  <div className="flex items-center gap-2 text-sm font-semibold text-white">
                    <UserPlus className="h-4 w-4 text-cyan-300" />
                    <span>Add Family Member</span>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="text"
                        value={memberName}
                        onChange={(e) => setMemberName(e.target.value)}
                        placeholder="Member Name"
                        required
                        className="w-full rounded-xl border border-white/15 bg-slate-950/70 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                      />
                    </div>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="email"
                        value={memberEmail}
                        onChange={(e) => setMemberEmail(e.target.value)}
                        placeholder="member@family.com"
                        required
                        className="w-full rounded-xl border border-white/15 bg-slate-950/70 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                      />
                    </div>
                    <div className="relative">
                      <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                      <input
                        type="password"
                        value={memberPassword}
                        onChange={(e) => setMemberPassword(e.target.value)}
                        placeholder="Temp Password (6+ chars)"
                        minLength={6}
                        required
                        className="w-full rounded-xl border border-white/15 bg-slate-950/70 py-2 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/40 bg-cyan-500/20 px-4 py-2 text-xs font-semibold text-cyan-50 transition hover:bg-cyan-500/30 disabled:opacity-60"
                    >
                      {isLoading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <UserPlus className="h-3.5 w-3.5" />
                      )}
                      <span>Add Member</span>
                    </button>
                  </div>
                </form>
              ) : null}

              {/* Family Members List */}
              <div>
                <h2 className="mb-3 text-xs font-semibold tracking-wider text-slate-400 uppercase">
                  Family Members ({family.members.length})
                </h2>

                <div className="space-y-2">
                  {family.members.map((member) => {
                    const isSelf = member.id === currentUser.id;
                    return (
                      <div
                        key={member.id}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/50 px-4 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-800 text-cyan-300">
                            {member.role === "admin" ? (
                              <Shield className="h-4 w-4 text-amber-300" />
                            ) : (
                              <User className="h-4 w-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-white">
                              {member.username}{" "}
                              {isSelf ? (
                                <span className="text-[11px] font-normal text-cyan-300">
                                  (You)
                                </span>
                              ) : null}
                            </p>
                            <p className="truncate text-xs text-slate-400">
                              {member.email}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className={[
                              "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                              member.role === "admin"
                                ? "border-amber-300/35 bg-amber-500/15 text-amber-200"
                                : "border-cyan-300/25 bg-cyan-500/10 text-cyan-200",
                            ].join(" ")}
                          >
                            {member.role === "admin" ? "Admin" : "Member"}
                          </span>

                          {isAdmin && !isSelf ? (
                            <button
                              type="button"
                              disabled={removingId === member.id}
                              onClick={() => handleRemoveMember(member.id)}
                              title="Remove from family"
                              className="rounded-lg border border-rose-400/25 bg-rose-500/10 p-1.5 text-rose-300 transition hover:bg-rose-500/25 hover:text-white disabled:opacity-50"
                            >
                              {removingId === member.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </GlassPanel>
      </div>
    </main>
  );
}
