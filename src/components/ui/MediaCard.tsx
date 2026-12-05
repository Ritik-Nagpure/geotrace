import Link from "next/link";
import { Camera, Film, Plus } from "lucide-react";

interface MediaCardPlaceholderProps {
  variant?: "photo" | "video";
  title?: string;
  subtitle?: string;
  uploadHref?: string;
  ctaLabel?: string;
}

export function MediaCardPlaceholder({
  variant = "photo",
  title = "No photos added yet",
  subtitle = "Pin your first memory to bring this coordinate to life.",
  uploadHref = "/upload",
  ctaLabel = "Add Photo",
}: MediaCardPlaceholderProps) {
  const Icon = variant === "video" ? Film : Camera;

  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-cyan-300/25 bg-slate-900/55 p-8 text-center backdrop-blur-md">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-400/25 bg-cyan-500/10 text-cyan-300 shadow-[0_0_24px_rgba(56,189,248,0.2)]">
        <Icon className="h-6 w-6" />
      </div>
      <h4 className="text-base font-semibold text-slate-100">{title}</h4>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-400">
        {subtitle}
      </p>
      <Link
        href={uploadHref}
        className="mt-5 inline-flex items-center gap-2 rounded-full border border-cyan-300/35 bg-cyan-400/15 px-4 py-2 text-xs font-semibold text-cyan-100 transition hover:border-cyan-300/60 hover:bg-cyan-400/25 hover:shadow-[0_0_20px_rgba(56,189,248,0.3)]"
      >
        <Plus className="h-3.5 w-3.5" />
        <span>{ctaLabel}</span>
      </Link>
    </div>
  );
}
