"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Download,
  Info,
  Loader2,
  RefreshCw,
  Search,
  Terminal,
} from "lucide-react";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { StarfieldBackdrop } from "@/components/ui/StarfieldBackdrop";
import type { AppLogDTO, AppLogLevel } from "@/types/geoorbit";

interface LogViewerProps {
  initialLogs: AppLogDTO[];
}

const LEVEL_BADGE: Record<AppLogLevel, string> = {
  error: "border-rose-400/40 bg-rose-500/15 text-rose-200",
  warn: "border-amber-400/40 bg-amber-500/15 text-amber-200",
  info: "border-cyan-400/35 bg-cyan-500/15 text-cyan-200",
  debug: "border-slate-400/30 bg-slate-500/15 text-slate-300",
};

function LevelIcon({ level }: { level: AppLogLevel }) {
  if (level === "error") return <AlertCircle className="h-3.5 w-3.5 text-rose-300" />;
  if (level === "warn") return <AlertTriangle className="h-3.5 w-3.5 text-amber-300" />;
  return <Info className="h-3.5 w-3.5 text-cyan-300" />;
}

export function LogViewer({ initialLogs }: LogViewerProps) {
  const [logs, setLogs] = useState<AppLogDTO[]>(initialLogs);
  const [levelFilter, setLevelFilter] = useState<AppLogLevel | "all">("all");
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLogs = async (
    nextLevel: AppLogLevel | "all" = levelFilter,
    nextSearch: string = search
  ) => {
    setIsLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        level: nextLevel,
        limit: "150",
      });
      if (nextSearch.trim()) {
        qs.set("search", nextSearch.trim());
      }
      const res = await fetch(`/api/logs?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as { logs?: AppLogDTO[]; error?: string };
      if (!res.ok) {
        setError(json.error || "Failed to refresh logs.");
        return;
      }
      setLogs(json.logs ?? []);
    } catch {
      setError("Network error while loading logs.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(logs, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `wandervault-logs-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="relative min-h-screen px-4 py-10 text-slate-100">
      <StarfieldBackdrop />

      <div className="relative z-10 mx-auto max-w-5xl space-y-6">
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
              href="/settings"
              className="rounded-full border border-white/15 bg-slate-950/70 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-300/45 hover:text-white"
            >
              Settings
            </Link>
            <button
              type="button"
              onClick={handleExportJson}
              disabled={logs.length === 0}
              className="inline-flex items-center gap-1.5 rounded-full border border-cyan-300/30 bg-cyan-500/15 px-3.5 py-2 text-xs font-semibold text-cyan-100 transition hover:bg-cyan-500/25 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>

        <GlassPanel glow className="space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-300/35 bg-cyan-500/15 text-cyan-300">
                <Terminal className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white">
                  Centralized Production Logs
                </h1>
                <p className="text-xs text-slate-400">
                  Real-time audit trail, API diagnostics, auth events, and
                  runtime errors persisted centrally.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void fetchLogs()}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-cyan-300/40 hover:bg-white/10 disabled:opacity-60"
            >
              {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              <span>Refresh</span>
            </button>
          </div>

          {/* Filters */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {(["all", "error", "warn", "info"] as const).map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    setLevelFilter(lvl);
                    void fetchLogs(lvl, search);
                  }}
                  className={[
                    "rounded-full border px-3 py-1 text-xs font-semibold capitalize transition",
                    levelFilter === lvl
                      ? "border-cyan-300/50 bg-cyan-500/20 text-cyan-100"
                      : "border-white/10 bg-slate-900/60 text-slate-400 hover:text-white",
                  ].join(" ")}
                >
                  {lvl}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetchLogs(levelFilter, search);
              }}
              className="flex flex-1 gap-2 sm:max-w-xs"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter event, route, requestId..."
                  className="w-full rounded-xl border border-white/15 bg-slate-900/70 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl border border-cyan-300/30 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25"
              >
                Search
              </button>
            </form>
          </div>

          {error ? (
            <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          ) : null}

          {logs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-slate-900/40 p-8 text-center text-xs text-slate-400">
              No logs match the selected filters yet.
            </div>
          ) : (
            <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
              {logs.map((entry) => (
                <div
                  key={entry.id}
                  className="rounded-xl border border-white/10 bg-slate-950/75 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={[
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase",
                          LEVEL_BADGE[entry.level],
                        ].join(" ")}
                      >
                        <LevelIcon level={entry.level} />
                        {entry.level}
                      </span>
                      <span className="font-mono font-semibold text-cyan-200">
                        {entry.event}
                      </span>
                      {entry.route ? (
                        <span className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                          {entry.route}
                        </span>
                      ) : null}
                      {entry.durationMs !== null ? (
                        <span className="font-mono text-[10px] text-slate-400">
                          {entry.durationMs}ms
                        </span>
                      ) : null}
                    </div>
                    <span
                      suppressHydrationWarning
                      className="font-mono text-[10px] text-slate-400"
                    >
                      {entry.createdAt.replace("T", " ").slice(0, 19)} UTC
                    </span>
                  </div>

                  <p className="mt-1.5 text-slate-200">{entry.message}</p>

                  {entry.requestId || entry.userId || entry.meta ? (
                    <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[10px] text-slate-400">
                      {entry.requestId ? <span>req:{entry.requestId}</span> : null}
                      {entry.userId ? <span>user:{entry.userId}</span> : null}
                      {entry.meta ? (
                        <span className="truncate text-slate-300">
                          {JSON.stringify(entry.meta)}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </GlassPanel>
      </div>
    </main>
  );
}
