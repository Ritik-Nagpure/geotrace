import type { ReactNode } from "react";

interface GlassPanelProps {
  children: ReactNode;
  className?: string;
  glow?: boolean;
}

export function GlassPanel({
  children,
  className = "",
  glow = false,
}: GlassPanelProps) {
  return (
    <div
      className={[
        "rounded-2xl border border-cyan-300/15 bg-slate-950/75 backdrop-blur-md",
        "shadow-[0_14px_38px_rgba(2,6,23,0.72)]",
        glow ? "ring-1 ring-cyan-400/20" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </div>
  );
}
