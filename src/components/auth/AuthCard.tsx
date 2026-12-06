"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Globe2,
  Loader2,
  Lock,
  Mail,
  Shield,
  User,
  Users,
} from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { StarfieldBackdrop } from "@/components/ui/StarfieldBackdrop";
import {
  createSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/lib/supabase/client";
import {
  adminSignupSchema,
  loginSchema,
  signupSchema,
} from "@/lib/validations/media";
import { useAppDispatch } from "@/store/hooks";
import { setAuthUser } from "@/store/globeSlice";
import type { AuthUserSummary } from "@/types/geoorbit";

interface AuthFormPanelProps {
  initialMode?: "login" | "signup";
  embedded?: boolean;
  redirectTo?: string;
}

type AuthTab = "login" | "signup" | "admin";

export function AuthFormPanel({
  initialMode = "login",
  embedded = false,
  redirectTo,
}: AuthFormPanelProps) {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const searchParams = useSearchParams();
  const nextPath = redirectTo ?? searchParams.get("next") ?? "/";
  const urlError =
    searchParams.get("error_description") || searchParams.get("error");

  const [tab, setTab] = useState<AuthTab>(initialMode);
  const [adminSubMode, setAdminSubMode] = useState<"admin-login" | "admin-signup">(
    "admin-login"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [error, setError] = useState<string | null>(urlError);
  const [notice, setNotice] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [oauthProvider, setOauthProvider] = useState<
    "google" | "github" | null
  >(null);

  const effectiveMode =
    tab === "admin" ? adminSubMode : tab === "signup" ? "signup" : "login";
  const showUsernameField =
    effectiveMode === "signup" || effectiveMode === "admin-signup";
  const showFamilyField = effectiveMode === "admin-signup";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const validation =
      effectiveMode === "admin-signup"
        ? adminSignupSchema.safeParse({ email, password, username, familyName })
        : effectiveMode === "signup"
          ? signupSchema.safeParse({ email, password, username })
          : loginSchema.safeParse({ email, password });

    if (!validation.success) {
      setError(validation.error.issues[0]?.message ?? "Invalid form input.");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: effectiveMode,
          email: email.trim(),
          password,
          username: showUsernameField ? username.trim() : undefined,
          familyName: showFamilyField ? familyName.trim() : undefined,
        }),
      });

      const payload = (await res.json()) as {
        user?: AuthUserSummary;
        error?: string;
      };

      if (!res.ok || !payload.user) {
        setError(payload.error || "Authentication failed. Please try again.");
        return;
      }

      dispatch(setAuthUser(payload.user));

      if (!embedded) {
        const destination =
          tab === "admin" && nextPath === "/" ? "/family" : nextPath;
        router.push(destination);
      }
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Network error while signing in. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleOAuth = async (provider: "google" | "github") => {
    setError(null);
    if (!isSupabaseConfigured()) {
      setError("Supabase environment variables are not configured yet.");
      return;
    }

    setOauthProvider(provider);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(
            nextPath
          )}`,
        },
      });

      if (oauthError) {
        setError(oauthError.message);
        setOauthProvider(null);
        return;
      }

      if (data?.url) {
        window.location.assign(data.url);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to start OAuth sign-in."
      );
      setOauthProvider(null);
    }
  };

  return (
    <GlassPanel glow className="w-full p-6 sm:p-7">
      <div className="mb-5 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300 shadow-[0_0_24px_rgba(56,189,248,0.28)]">
          {tab === "admin" ? (
            <Shield className="h-5 w-5" />
          ) : (
            <Globe2 className="h-5 w-5" />
          )}
        </div>
        <h2 className="text-lg font-bold tracking-tight text-white">
          {tab === "admin"
            ? adminSubMode === "admin-signup"
              ? "Create Family Admin"
              : "Family Admin Login"
            : tab === "signup"
              ? "Create Explorer Account"
              : "Sign In to WanderVault"}
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          {tab === "admin"
            ? "Manage family members and shared family pins."
            : tab === "signup"
              ? "Join to unlock pinned locations and upload photos & videos."
              : "Sign in to view your location list and pin travel memories."}
        </p>
      </div>

      {/* 3-Tab Mode Switcher: Sign In | Sign Up | Admin */}
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-slate-900/70 p-1 text-xs">
        <button
          type="button"
          onClick={() => {
            setTab("login");
            setError(null);
            setNotice(null);
          }}
          className={[
            "rounded-lg py-1.5 font-semibold transition",
            tab === "login"
              ? "bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/40"
              : "text-slate-400 hover:text-slate-200",
          ].join(" ")}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("signup");
            setError(null);
            setNotice(null);
          }}
          className={[
            "rounded-lg py-1.5 font-semibold transition",
            tab === "signup"
              ? "bg-cyan-500/20 text-cyan-100 ring-1 ring-cyan-400/40"
              : "text-slate-400 hover:text-slate-200",
          ].join(" ")}
        >
          Sign Up
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("admin");
            setError(null);
            setNotice(null);
          }}
          className={[
            "inline-flex items-center justify-center gap-1 rounded-lg py-1.5 font-semibold transition",
            tab === "admin"
              ? "bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40"
              : "text-slate-400 hover:text-slate-200",
          ].join(" ")}
        >
          <Shield className="h-3 w-3" />
          <span>Admin</span>
        </button>
      </div>

      {/* Admin Login / Create Family Admin sub-toggle */}
      {tab === "admin" ? (
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg border border-amber-400/20 bg-amber-500/5 p-1 text-[11px]">
          <button
            type="button"
            onClick={() => {
              setAdminSubMode("admin-login");
              setError(null);
            }}
            className={[
              "rounded-md py-1 font-semibold transition",
              adminSubMode === "admin-login"
                ? "bg-amber-400/20 text-amber-100"
                : "text-slate-400 hover:text-slate-200",
            ].join(" ")}
          >
            Admin Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setAdminSubMode("admin-signup");
              setError(null);
            }}
            className={[
              "rounded-md py-1 font-semibold transition",
              adminSubMode === "admin-signup"
                ? "bg-amber-400/20 text-amber-100"
                : "text-slate-400 hover:text-slate-200",
            ].join(" ")}
          >
            New Family Admin
          </button>
        </div>
      ) : (
        <>
          {/* OAuth Providers */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={oauthProvider !== null}
              onClick={() => handleOAuth("google")}
              className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-cyan-300/40 hover:bg-white/10 disabled:opacity-60"
            >
              {oauthProvider === "google" ? "Connecting..." : "Google"}
            </button>
            <button
              type="button"
              disabled={oauthProvider !== null}
              onClick={() => handleOAuth("github")}
              className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-slate-100 transition hover:border-cyan-300/40 hover:bg-white/10 disabled:opacity-60"
            >
              {oauthProvider === "github" ? "Connecting..." : "GitHub"}
            </button>
          </div>

          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-[10px] tracking-wider text-slate-400 uppercase">
              or with email
            </span>
            <div className="h-px flex-1 bg-white/10" />
          </div>
        </>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <AnimatePresence initial={false}>
          {showFamilyField ? (
            <motion.div
              key="family-name-field"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22 }}
              className="overflow-hidden"
            >
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Family Name
              </label>
              <div className="relative">
                <Users className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                  placeholder="Nagpure Family"
                  required
                  className="w-full rounded-xl border border-white/15 bg-slate-900/70 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                />
              </div>
            </motion.div>
          ) : null}

          {showUsernameField ? (
            <motion.div
              key="username-field"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22 }}
              className="overflow-hidden"
            >
              <label className="mb-1 block text-xs font-medium text-slate-300">
                Explorer Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="nova_traveler"
                  required
                  className="w-full rounded-xl border border-white/15 bg-slate-900/70 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                />
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="astronaut@wandervault.space"
              required
              className="w-full rounded-xl border border-white/15 bg-slate-900/70 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-300">
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              className="w-full rounded-xl border border-white/15 bg-slate-900/70 py-2 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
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
          disabled={isLoading}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-cyan-300/40 bg-gradient-to-r from-cyan-500/30 to-indigo-500/30 py-2.5 text-sm font-semibold text-white transition hover:border-cyan-300/70 hover:from-cyan-500/45 hover:to-indigo-500/45 disabled:opacity-60"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Authenticating...</span>
            </>
          ) : (
            <span>
              {effectiveMode === "admin-signup"
                ? "Create Family & Sign In"
                : effectiveMode === "admin-login"
                  ? "Sign In as Admin"
                  : effectiveMode === "signup"
                    ? "Create Account"
                    : "Sign In"}
            </span>
          )}
        </button>
      </form>
    </GlassPanel>
  );
}

interface AuthCardProps {
  mode: "login" | "signup";
}

export function AuthCard({ mode }: AuthCardProps) {
  return (
    <main className="relative flex min-h-screen items-center justify-center px-4 py-12 text-slate-100">
      <StarfieldBackdrop />

      <Link
        href="/"
        className="fixed left-5 top-5 z-20 inline-flex items-center gap-2 rounded-full border border-white/15 bg-slate-950/65 px-4 py-2 text-xs font-semibold text-slate-200 backdrop-blur-md transition hover:border-cyan-300/40 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to Earth</span>
      </Link>

      <div className="relative z-10 w-full max-w-md">
        <AuthFormPanel initialMode={mode} />
      </div>
    </main>
  );
}
