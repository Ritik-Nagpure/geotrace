"use client";

import Link from "next/link";
import { Check, Lock, UserCheck, Users } from "lucide-react";
import type { PinVisibility } from "@/db/schema";
import type { FamilyMemberDTO } from "@/types/geoorbit";

interface FamilyTagSelectorProps {
  familyMembers: FamilyMemberDTO[];
  ownerId?: string | null;
  selectedIds: string[];
  onChange: (nextIds: string[]) => void;
  visibility: PinVisibility;
}

export function FamilyTagSelector({
  familyMembers,
  ownerId,
  selectedIds,
  onChange,
  visibility,
}: FamilyTagSelectorProps) {
  const taggableMembers = familyMembers.filter((m) => m.id !== ownerId);

  const toggleMember = (memberId: string) => {
    if (selectedIds.includes(memberId)) {
      onChange(selectedIds.filter((id) => id !== memberId));
    } else {
      onChange([...selectedIds, memberId]);
    }
  };

  const allSelected =
    taggableMembers.length > 0 &&
    taggableMembers.every((m) => selectedIds.includes(m.id));

  return (
    <div className="rounded-xl border border-white/10 bg-slate-900/55 p-3.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserCheck className="h-4 w-4 text-cyan-300" />
          <span className="text-xs font-semibold text-slate-200">
            Tag Family Members
          </span>
        </div>

        {taggableMembers.length > 0 ? (
          <button
            type="button"
            onClick={() =>
              onChange(allSelected ? [] : taggableMembers.map((m) => m.id))
            }
            className="text-[11px] font-medium text-cyan-300 transition hover:text-cyan-100"
          >
            {allSelected ? "Clear All" : "Tag Everyone"}
          </button>
        ) : null}
      </div>

      {taggableMembers.length === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-white/15 bg-slate-950/50 px-3 py-2.5 text-[11px] text-slate-400">
          <span>
            No other family members found yet. Add family accounts to tag &
            share pins with them.
          </span>
          <Link
            href="/family"
            className="inline-flex items-center gap-1 font-semibold text-cyan-300 hover:text-cyan-200"
          >
            <Users className="h-3 w-3" />
            Manage Family
          </Link>
        </div>
      ) : (
        <>
          <p className="mb-2.5 flex items-center gap-1.5 text-[11px] text-slate-400">
            {visibility === "private" ? (
              <>
                <Lock className="h-3 w-3 shrink-0 text-amber-300" />
                <span>
                  While set to Private, only you see this pin. Switch to Family
                  above to share with tagged members.
                </span>
              </>
            ) : (
              <span>
                Only family members tagged here will see this pin on their
                Earth.
              </span>
            )}
          </p>

          <div className="flex flex-wrap gap-2">
            {taggableMembers.map((member) => {
              const selected = selectedIds.includes(member.id);
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => toggleMember(member.id)}
                  className={[
                    "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                    selected
                      ? "border-cyan-300/60 bg-cyan-500/20 text-white shadow-[0_0_12px_rgba(56,189,248,0.2)]"
                      : "border-white/15 bg-slate-950/60 text-slate-300 hover:border-white/30 hover:text-white",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "flex h-4 w-4 items-center justify-center rounded-full border text-[10px]",
                      selected
                        ? "border-cyan-300 bg-cyan-400 text-slate-950"
                        : "border-white/25 bg-white/5 text-transparent",
                    ].join(" ")}
                  >
                    <Check className="h-2.5 w-2.5" />
                  </span>
                  <span>{member.username}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
