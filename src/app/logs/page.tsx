import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { queryAppLogs } from "@/db/queries/logs";
import { getServerSessionUser } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { LogViewer } from "@/components/logs/LogViewer";
import { GlassPanel } from "@/components/ui/GlassPanel";
import { StarfieldBackdrop } from "@/components/ui/StarfieldBackdrop";

export const dynamic = "force-dynamic";

export default async function LogsPage() {
  const user = await getServerSessionUser();
  if (!user) {
    redirect("/login?next=/logs");
  }

  if (user.role !== "admin") {
    logger.warn("auth.logs.page_denied", "Non-admin user attempted to open /logs", {
      userId: user.id,
      route: "GET /logs",
      meta: { role: user.role },
    });

    return (
      <main className="relative flex min-h-screen items-center justify-center px-4 text-slate-100">
        <StarfieldBackdrop />
        <GlassPanel glow className="relative z-10 max-w-md space-y-4 p-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/15 text-amber-300">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-white">Admin Access Required</h1>
          <p className="text-xs text-slate-400">
            Centralized production logs are restricted to Family Admin accounts.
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

  const initialLogs = await queryAppLogs({ limit: 100 });
  return <LogViewer initialLogs={initialLogs} />;
}
