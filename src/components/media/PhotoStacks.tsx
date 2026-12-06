"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Camera, Compass, ImagePlus, MapPin } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { selectLocation } from "@/store/globeSlice";
import type { FeaturedClusterCardDTO } from "@/types/geoorbit";

interface PhotoStacksProps {
  clusters: FeaturedClusterCardDTO[][];
}

const PLACEHOLDER_CLUSTERS = [
  {
    id: "placeholder-1",
    caption: "Alpine Peaks",
    hint: "Pin mountain views",
    cards: [
      { rot: -9, x: -16, y: 8 },
      { rot: 7, x: 14, y: -5 },
      { rot: -2, x: 0, y: 0 },
    ],
  },
  {
    id: "placeholder-2",
    caption: "Coastal Horizons",
    hint: "Pin beach & sea shots",
    cards: [
      { rot: -8, x: -14, y: 6 },
      { rot: 8, x: 15, y: -6 },
      { rot: 2, x: 0, y: 0 },
    ],
  },
  {
    id: "placeholder-3",
    caption: "Hidden Wonders",
    hint: "Pin caves & forests",
    cards: [
      { rot: -10, x: -15, y: 7 },
      { rot: 7, x: 13, y: -4 },
      { rot: -3, x: 0, y: 0 },
    ],
  },
];

function computeFanTransform(
  idx: number,
  total: number,
  isHovered: boolean,
  baseRot: number,
  baseX: number,
  baseY: number
) {
  if (!isHovered) {
    return { rotate: baseRot, x: baseX, y: baseY, scale: 1 };
  }

  // Spread all cards widely on hover so underlying photos are clearly visible
  if (total === 1) {
    return { rotate: 0, x: 0, y: -6, scale: 1.06 };
  }
  if (total === 2) {
    return idx === 0
      ? { rotate: -13, x: -46, y: 6, scale: 1.02 }
      : { rotate: 11, x: 46, y: -4, scale: 1.05 };
  }
  if (idx === 0) {
    return { rotate: -16, x: -58, y: 10, scale: 1.0 };
  }
  if (idx === 1) {
    return { rotate: 15, x: 56, y: 8, scale: 1.02 };
  }
  return { rotate: 0, x: 0, y: -12, scale: 1.06 };
}

function PaperClipIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="pointer-events-none absolute -top-2.5 left-4 z-20 h-6 w-6 text-slate-300 drop-shadow-md"
      aria-hidden="true"
    >
      <path
        d="M15.5 6.5L8.5 13.5C7.12 14.88 7.12 17.12 8.5 18.5C9.88 19.88 12.12 19.88 13.5 18.5L20 12C22.21 9.79 22.21 6.21 20 4C17.79 1.79 14.21 1.79 12 4L5.5 10.5C3.84 12.16 3.84 14.84 5.5 16.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PlaceholderCluster({
  cluster,
}: {
  cluster: (typeof PLACEHOLDER_CLUSTERS)[number];
}) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <motion.div
      onHoverStart={() => setIsHovered(true)}
      onHoverEnd={() => setIsHovered(false)}
      className="relative h-[142px] w-[142px] xl:h-[158px] xl:w-[154px]"
    >
      {cluster.cards.map((card, idx) => {
        const isTop = idx === cluster.cards.length - 1;
        const target = computeFanTransform(
          idx,
          cluster.cards.length,
          isHovered,
          card.rot,
          card.x,
          card.y
        );

        return (
          <motion.div
            key={idx}
            animate={target}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            style={{ zIndex: idx + 1 }}
            className="absolute inset-0 rounded-sm border border-white/25 bg-slate-100/95 p-2 pb-6 shadow-[0_18px_40px_rgba(2,6,23,0.72)]"
          >
            {isTop ? <PaperClipIcon /> : null}
            <div className="flex h-full w-full flex-col items-center justify-center rounded-[2px] border border-dashed border-slate-300 bg-gradient-to-br from-slate-200 via-sky-50 to-slate-200 px-2 text-center">
              <Camera className="mb-1 h-5 w-5 text-slate-400" />
              <span className="text-[10px] font-medium text-slate-500">
                {cluster.hint}
              </span>
            </div>
            {isTop ? (
              <p className="mt-1.5 truncate text-center font-serif text-[11px] italic text-slate-700">
                {cluster.caption}
              </p>
            ) : null}
          </motion.div>
        );
      })}
    </motion.div>
  );
}

function LivePhotoCluster({
  cards,
  onSelectCard,
}: {
  cards: FeaturedClusterCardDTO[];
  onSelectCard: (card: FeaturedClusterCardDTO) => void;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const [focusedIdx, setFocusedIdx] = useState<number | null>(null);

  return (
    <motion.div
      onHoverStart={() => setIsHovered(true)}
      onHoverEnd={() => {
        setIsHovered(false);
        setFocusedIdx(null);
      }}
      className="relative h-[142px] w-[142px] cursor-pointer xl:h-[158px] xl:w-[154px]"
    >
      {cards.map((card, idx) => {
        const isTop = idx === cards.length - 1;
        const target = computeFanTransform(
          idx,
          cards.length,
          isHovered,
          card.rotation,
          card.offsetX,
          card.offsetY
        );

        return (
          <motion.button
            key={card.id}
            type="button"
            onClick={() => onSelectCard(card)}
            onMouseEnter={() => setFocusedIdx(idx)}
            onMouseLeave={() => setFocusedIdx(null)}
            animate={{
              ...target,
              scale: focusedIdx === idx ? 1.09 : target.scale,
            }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            style={{ zIndex: focusedIdx === idx ? 25 : idx + 1 }}
            className="group absolute inset-0 rounded-sm bg-[#f8fafc] p-2 pb-7 text-left shadow-[0_20px_45px_rgba(2,6,23,0.75)] focus:outline-none focus:ring-2 focus:ring-cyan-400"
          >
            {isTop ? <PaperClipIcon /> : null}
            <div className="relative h-full w-full overflow-hidden rounded-[2px] bg-slate-200">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={card.url}
                alt={card.caption}
                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              />
              <span className="absolute right-1.5 top-1.5 flex items-center gap-0.5 rounded-full bg-slate-950/70 px-1.5 py-0.5 text-[9px] font-medium text-cyan-200 backdrop-blur-sm">
                <MapPin className="h-2.5 w-2.5" />
                {card.country}
              </span>
            </div>
            <p className="mt-1.5 truncate text-center font-serif text-[11px] italic text-slate-700">
              {card.caption}
            </p>
          </motion.button>
        );
      })}
    </motion.div>
  );
}

export function PhotoStacks({ clusters }: PhotoStacksProps) {
  const dispatch = useAppDispatch();
  const locations = useAppSelector((state) => state.globe.locations);

  const handleSelectCard = (card: FeaturedClusterCardDTO) => {
    dispatch(
      selectLocation({
        locationId: card.locationId,
        lat: card.latitude,
        lng: card.longitude,
        preferredTab: "photo",
      })
    );
  };

  const handleInspectLatestPin = () => {
    const firstWithMedia =
      locations.find((l) => l.mediaCount > 0) ?? locations[0];
    if (!firstWithMedia) return;
    dispatch(
      selectLocation({
        locationId: firstWithMedia.id,
        lat: firstWithMedia.latitude,
        lng: firstWithMedia.longitude,
      })
    );
  };

  const remainingPlaceholders = Math.max(0, 3 - clusters.length);

  return (
    <motion.div
      initial={{ opacity: 0, x: 30 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 30 }}
      transition={{ duration: 0.35 }}
      className="flex flex-col items-center gap-5"
    >
      {/* 3 Polaroid Clusters */}
      <div className="flex flex-row flex-wrap items-center justify-center gap-6 lg:flex-col lg:gap-5">
        {clusters.map((cluster, index) => (
          <LivePhotoCluster
            key={cluster[0]?.id ?? index}
            cards={cluster}
            onSelectCard={handleSelectCard}
          />
        ))}

        {PLACEHOLDER_CLUSTERS.slice(0, remainingPlaceholders).map(
          (placeholder) => (
            <PlaceholderCluster key={placeholder.id} cluster={placeholder} />
          )
        )}
      </div>

      {/* Distinct Task: Inspect Featured Pin (when pins exist) or Start First Pin */}
      {locations.length > 0 ? (
        <button
          type="button"
          onClick={handleInspectLatestPin}
          className="group inline-flex items-center gap-2 rounded-full border border-cyan-300/35 bg-slate-950/75 px-4 py-2 text-xs font-semibold text-cyan-100 shadow-[0_10px_30px_rgba(2,6,23,0.7)] backdrop-blur-xl transition hover:border-cyan-300/70 hover:bg-cyan-500/20 hover:shadow-[0_0_25px_rgba(56,189,248,0.35)]"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-cyan-400/20 text-cyan-300 transition group-hover:bg-cyan-400/30">
            <Compass className="h-3.5 w-3.5" />
          </span>
          <span>Jump to Featured Pin</span>
        </button>
      ) : (
        <Link
          href="/upload"
          className="group inline-flex items-center gap-2 rounded-full border border-cyan-300/35 bg-slate-950/75 px-4 py-2 text-xs font-semibold text-cyan-100 shadow-[0_10px_30px_rgba(2,6,23,0.7)] backdrop-blur-xl transition hover:border-cyan-300/70 hover:bg-cyan-500/20 hover:shadow-[0_0_25px_rgba(56,189,248,0.35)]"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-cyan-400/20 text-cyan-300 transition group-hover:bg-cyan-400/30">
            <ImagePlus className="h-3.5 w-3.5" />
          </span>
          <span>Create Your First Pin</span>
        </Link>
      )}
    </motion.div>
  );
}
