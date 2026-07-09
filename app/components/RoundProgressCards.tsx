"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { matchIsLocked } from "../../convex/lib/schedule";

type Pick = {
  slot: string;
  winner?: string;
  winnerGoals?: number;
  loserGoals?: number;
};

type SlotRow = { key: string; label: string; value: string; placeholder: boolean };

type RoundKey = "r16" | "qf" | "sf" | "fn";

type Props = {
  picks: Pick[];
  /** Manual emergency lock switch (settings.r16Locked) — forces all non-R32
   * matches locked regardless of kickoff time. */
  r16ForceLocked?: boolean;
};

// The dashboard "bracket map": one compact, expandable card per scoring round.
// Replaces the old flat 30-row wall. R16 is the active round (coral, expanded
// by default); QF/SF are upcoming (peach, chip shows "N OPEN" or "LOCKED"); Final is the gold special.
// R32 (tutorial) is intentionally absent here — it lives in its own banner.
export function RoundProgressCards({ picks, r16ForceLocked }: Props) {
  const [open, setOpen] = useState<Record<RoundKey, boolean>>({
    r16: true,
    qf: false,
    sf: false,
    fn: false,
  });
  const toggle = (k: RoundKey) =>
    setOpen((o) => ({ ...o, [k]: !o[k] }));

  const now = Date.now();
  const chipFor = (slotIds: string[]): string => {
    const open = slotIds.filter(
      (id) => !matchIsLocked(id, { r16Locked: !!r16ForceLocked }, now),
    ).length;
    return open === 0 ? "LOCKED" : `${open} OPEN`;
  };

  const bySlot = new Map<string, Pick>();
  for (const p of picks) bySlot.set(p.slot, p);

  const pickName = (slot: string): SlotRow => {
    const w = bySlot.get(slot)?.winner;
    return {
      key: slot,
      label: slot,
      value: w ?? "— pick —",
      placeholder: !w,
    };
  };

  const filled = (slots: string[]) =>
    slots.filter((s) => bySlot.get(s)?.winner).length;

  const r16Slots = Array.from({ length: 8 }, (_, i) => `R16-${i + 1}`);
  const qfSlots = Array.from({ length: 4 }, (_, i) => `QF-${i + 1}`);
  const sfSlots = Array.from({ length: 2 }, (_, i) => `SF-${i + 1}`);

  const finalPick = bySlot.get("F");
  const finalScore =
    finalPick?.winnerGoals != null && finalPick?.loserGoals != null
      ? `${finalPick.winnerGoals} : ${finalPick.loserGoals}`
      : "— : —";
  const finalRows: SlotRow[] = [
    {
      key: "CHAMPION",
      label: "CHAMPION",
      value: finalPick?.winner ?? "— pick —",
      placeholder: !finalPick?.winner,
    },
    {
      key: "SCORE",
      label: "SCORE",
      value: finalScore,
      placeholder: finalPick?.winnerGoals == null,
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      <RoundCard
        variant="active"
        badge="R16"
        name="Round of 16"
        chip={chipFor(r16Slots)}
        filled={filled(r16Slots)}
        total={8}
        rows={r16Slots.map(pickName)}
        href="/bracket#r16"
        isOpen={open.r16}
        onToggle={() => toggle("r16")}
      />
      <RoundCard
        variant="upcoming"
        badge="QF"
        name="Quarterfinals"
        chip={chipFor(qfSlots)}
        filled={filled(qfSlots)}
        total={4}
        rows={qfSlots.map(pickName)}
        href="/bracket#qf"
        isOpen={open.qf}
        onToggle={() => toggle("qf")}
      />
      <RoundCard
        variant="upcoming"
        badge="SF"
        name="Semifinals"
        chip={chipFor(sfSlots)}
        filled={filled(sfSlots)}
        total={2}
        rows={sfSlots.map(pickName)}
        href="/bracket#sf"
        isOpen={open.sf}
        onToggle={() => toggle("sf")}
      />
      <RoundCard
        variant="final"
        badge="🏆"
        name="Final"
        chip={chipFor(["F"])}
        filled={finalPick?.winner ? 1 : 0}
        total={1}
        rows={finalRows}
        href="/bracket#f"
        isOpen={open.fn}
        onToggle={() => toggle("fn")}
      />
    </div>
  );
}

type RoundCardProps = {
  variant: "active" | "upcoming" | "final";
  badge: string;
  name: string;
  chip: string;
  filled: number;
  total: number;
  rows: SlotRow[];
  /** Deep link into the card stack at this round (e.g. "/bracket#qf"). */
  href: string;
  isOpen: boolean;
  onToggle: () => void;
};

function RoundCard({
  variant,
  badge,
  name,
  chip,
  filled,
  total,
  rows,
  href,
  isOpen,
  onToggle,
}: RoundCardProps) {
  const pct = total > 0 ? Math.round((filled / total) * 100) : 0;

  const shell =
    variant === "active"
      ? "border-2 border-primary bg-card shadow-[0_8px_20px_var(--primary-tint)]"
      : variant === "final"
        ? "border border-amber/50 bg-amber-tint"
        : "border border-border-soft bg-card";

  const badgeCls =
    variant === "active"
      ? "bg-primary text-primary-foreground text-[13px]"
      : variant === "final"
        ? "bg-amber text-on-amber text-lg"
        : "bg-accent text-muted-foreground text-sm";

  const nameCls =
    variant === "active"
      ? "text-foreground"
      : variant === "final"
        ? "text-amber-ink"
        : "text-fg-subtle";

  const chipCls =
    variant === "active"
      ? "bg-secondary text-white"
      : variant === "final"
        ? "bg-amber/30 text-amber-ink"
        : "bg-muted text-muted-foreground";

  const countCls =
    variant === "active"
      ? "text-primary"
      : variant === "final"
        ? "text-amber-ink"
        : "text-fg-faint";

  const trackCls =
    variant === "final" ? "bg-amber/25" : "bg-accent";
  const fillCls =
    variant === "active"
      ? "bg-primary"
      : variant === "final"
        ? "bg-amber"
        : "bg-transparent";

  return (
    <div className={cn("overflow-hidden rounded-[18px]", shell)}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={isOpen}
        className="flex w-full items-center gap-3 p-3.5 text-left"
      >
        <span
          className={cn(
            "flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl font-display font-bold",
            badgeCls,
          )}
        >
          {badge}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span className={cn("font-display text-[15px] font-semibold", nameCls)}>
              {name}
            </span>
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.06em]",
                chipCls,
              )}
            >
              {chip}
            </span>
          </span>
          <span className={cn("mt-1.5 block h-1.5 overflow-hidden rounded-full", trackCls)}>
            <motion.span
              className={cn("block h-full rounded-full", fillCls)}
              initial={false}
              animate={{ width: `${pct}%` }}
              transition={{ type: "spring", stiffness: 120, damping: 20 }}
            />
          </span>
        </span>
        <span className="flex flex-shrink-0 flex-col items-end gap-1">
          <span className={cn("font-display text-[15px] font-bold leading-none", countCls)}>
            {filled}
            <span className="text-[11px] text-fg-faint">/{total}</span>
          </span>
          <motion.span
            animate={{ rotate: isOpen ? 180 : 0 }}
            transition={{ duration: 0.2 }}
            className="text-fg-faint"
          >
            <ChevronDown className="h-4 w-4" />
          </motion.span>
        </span>
      </button>

      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            key="content"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.2, 0.75, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="px-3.5 pb-3">
              {rows.map((row) => (
                <div
                  key={row.key}
                  className={cn(
                    "flex items-center justify-between border-t py-1.5",
                    variant === "final" ? "border-amber/40" : "border-border-soft",
                  )}
                >
                  <span
                    className={cn(
                      "font-sans text-[11px] font-bold tracking-[0.02em]",
                      variant === "final" ? "text-amber-ink" : "text-fg-faint",
                    )}
                  >
                    {row.label}
                  </span>
                  <span
                    className={cn(
                      "font-display text-[13px] font-semibold",
                      row.placeholder
                        ? "italic text-fg-faint"
                        : "text-foreground",
                    )}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
              <Link
                href={href}
                className={cn(
                  "mt-2 flex items-center justify-center rounded-xl py-2 font-display text-[12.5px] font-semibold transition-transform active:scale-[0.98]",
                  variant === "active"
                    ? "bg-primary text-primary-foreground"
                    : variant === "final"
                      ? "bg-amber/30 text-amber-ink"
                      : "bg-primary-tint text-muted-foreground",
                )}
              >
                Jump to these picks →
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
