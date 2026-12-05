import type { GeographyType } from "@/db/schema";
import { getGeographyMeta } from "@/lib/geography";

interface LocationBadgeProps {
  geographyType: GeographyType;
  country?: string;
  size?: "sm" | "md";
}

export function LocationBadge({
  geographyType,
  country,
  size = "sm",
}: LocationBadgeProps) {
  const meta = getGeographyMeta(geographyType);
  const sizeClasses =
    size === "sm" ? "px-2.5 py-0.5 text-xs" : "px-3 py-1 text-sm";

  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full border font-medium backdrop-blur-md",
        meta.badgeClass,
        sizeClasses,
      ].join(" ")}
    >
      <span aria-hidden="true">{meta.emoji}</span>
      <span>{meta.label}</span>
      {country ? (
        <>
          <span className="opacity-40">•</span>
          <span className="text-slate-200">{country}</span>
        </>
      ) : null}
    </span>
  );
}
