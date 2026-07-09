"use client";

// Daily recap — direction 1b "full-screen celebration" from the dark-mode +
// scoring handoff. Shown once per day on the dashboard when scored matches
// (R16 onward — the R32 tutorial is unscored and lives in /reveal) that the
// player picked have finished but haven't been seen yet: a welcome beat, then
// a staggered reveal with a giant count-up of the points actually earned,
// per-match compare chips, the perfect-pick streak, and confetti when every
// call was exact.

import { useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import type { PickLike, ResultLike } from "../convex/lib/scoring";
import { markRecapShown, markRevealed, revealScore } from "@/lib/reveal";
import { Confetti, useCountUp } from "./RevealFx";

export type RecapItem = {
  slot: string;
  pick: PickLike & { winner: string };
  res: ResultLike & { teamA?: string; teamB?: string };
};

type Props = {
  firstName: string;
  /** Finished-but-unrevealed tutorial matches, in match order. */
  items: RecapItem[];
  /** Trailing perfect-pick streak across all finished tutorial matches. */
  streak: number;
  onClose: () => void;
};

function toCode(team: string): string {
  return team.length <= 3 ? team.toUpperCase() : team.slice(0, 3).toUpperCase();
}

function chipScore(winner: string, wg?: number, lg?: number): string {
  return wg != null && lg != null
    ? `${toCode(winner)} ${wg}–${lg}`
    : toCode(winner);
}

// Staggered fade + 14px rise for the post-reveal column.
function Rise({ i, children }: { i: number; children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.1 + i * 0.14 }}
      className="flex w-full flex-col items-center"
    >
      {children}
    </motion.div>
  );
}

export function DailyRecap({ firstName, items, streak, onClose }: Props) {
  const [revealed, setRevealed] = useState(false);
  const [burst, setBurst] = useState(0);

  const scores = useMemo(
    () => items.map((it) => revealScore(it.pick, it.res)),
    [items],
  );
  const total = scores.reduce((sum, s) => sum + s.total, 0);
  const allExact = scores.length > 0 && scores.every((s) => s.isExact);
  const shown = useCountUp(total, revealed);

  const eyebrow = allExact
    ? "✦ Perfect call ✦"
    : total > 0
      ? "✦ Points banked ✦"
      : "✦ Results are in ✦";
  const many = items.length > 1;

  function reveal() {
    setRevealed(true);
    for (const it of items) markRevealed(it.slot);
    markRecapShown();
    if (allExact) setBurst((b) => b + 1);
  }

  function dismiss() {
    markRecapShown();
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-40 overflow-y-auto"
      style={{
        background:
          "radial-gradient(120% 60% at 50% 8%, var(--amber-tint), transparent 52%), var(--background)",
      }}
    >
      <Confetti burst={burst} />
      <button
        type="button"
        onClick={revealed ? onClose : dismiss}
        aria-label="Close recap"
        className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-card text-sm text-muted-foreground"
      >
        ✕
      </button>

      <div className="mx-auto flex min-h-full w-full max-w-md flex-col items-center justify-center gap-4 px-6 py-14 text-center">
        {!revealed ? (
          <>
            <motion.div
              className="text-[52px] leading-none"
              animate={{ opacity: [1, 0.55, 1] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
            >
              🌅
            </motion.div>
            <h1 className="font-display text-[26px] font-bold leading-tight text-foreground">
              Welcome back, {firstName}!
            </h1>
            <p className="max-w-[280px] text-[13.5px] font-semibold text-muted-foreground">
              {many
                ? `${items.length} matches you picked wrapped up while you were away.`
                : "A match you picked wrapped up while you were away."}
            </p>
            <button
              type="button"
              onClick={reveal}
              className="mt-2 rounded-[16px] bg-primary px-[30px] py-4 font-display text-[17px] font-semibold text-primary-foreground shadow-[var(--shadow-glow)] transition-transform active:scale-[0.98]"
            >
              See how you did →
            </button>
            <p className="text-[11.5px] font-semibold text-fg-subtle">
              Tap to reveal your points
            </p>
            <button
              type="button"
              onClick={dismiss}
              className="mt-3 text-[12px] font-semibold text-fg-subtle underline"
            >
              Not now
            </button>
          </>
        ) : (
          <>
            <Rise i={0}>
              <div className="font-display text-[11px] font-bold uppercase tracking-[0.14em] text-secondary">
                {eyebrow}
              </div>
            </Rise>

            <Rise i={1}>
              <motion.div
                initial={{ scale: 0.55 }}
                animate={{ scale: [0.55, 1.1, 1] }}
                transition={{ duration: 0.6, times: [0, 0.7, 1] }}
                className="font-display text-[96px] font-bold leading-none text-secondary"
                style={{
                  textShadow:
                    "0 0 40px color-mix(in srgb, var(--secondary) 40%, transparent)",
                }}
              >
                {shown}
              </motion.div>
              <div className="mt-1 font-display text-[11px] font-bold uppercase tracking-[0.14em] text-fg-subtle">
                Points
              </div>
            </Rise>

            <Rise i={2}>
              <h1 className="font-display text-[22px] font-bold leading-tight text-foreground">
                You scored {total} {total === 1 ? "point" : "points"}!
              </h1>
            </Rise>

            <Rise i={3}>
              <div className="flex w-full flex-col gap-2">
                {items.map((it, k) => (
                  <div key={it.slot} className="flex items-stretch gap-2">
                    <span className="flex-1 rounded-[14px] border border-border bg-card px-3 py-2.5">
                      <span className="block font-display text-[9px] font-bold uppercase tracking-[0.08em] text-fg-subtle">
                        Your pick
                      </span>
                      <span className="block font-display text-[15px] font-bold text-foreground">
                        {chipScore(
                          it.pick.winner,
                          it.pick.mode === "advanced" ? it.pick.winnerGoals : undefined,
                          it.pick.mode === "advanced" ? it.pick.loserGoals : undefined,
                        )}
                      </span>
                    </span>
                    <span className="flex-1 rounded-[14px] border border-secondary bg-teal-tint px-3 py-2.5">
                      <span className="block font-display text-[9px] font-bold uppercase tracking-[0.08em] text-secondary">
                        Final {scores[k].isExact ? "✓" : ""}
                      </span>
                      <span className="block font-display text-[15px] font-bold text-secondary">
                        {chipScore(it.res.winner ?? "?", it.res.winnerGoals, it.res.loserGoals)}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </Rise>

            {streak > 0 && (
              <Rise i={4}>
                <div className="w-full rounded-[16px] border border-amber/50 bg-amber-tint px-4 py-3">
                  <div className="font-display text-[14px] font-semibold text-amber-ink">
                    🔥 Hot streak
                  </div>
                  <div className="text-[11.5px] font-semibold text-muted-foreground">
                    {streak} perfect {streak === 1 ? "call" : "calls"} in a row
                  </div>
                </div>
              </Rise>
            )}

            <Rise i={5}>
              <Link
                href="/leaderboard"
                className="mt-1 w-full rounded-[16px] bg-primary px-[30px] py-4 text-center font-display text-[17px] font-semibold text-primary-foreground shadow-[var(--shadow-glow)] transition-transform active:scale-[0.98]"
              >
                See the leaderboard →
              </Link>
              <div className="mt-3 flex items-center gap-5">
                <button
                  type="button"
                  onClick={onClose}
                  className="text-[12px] font-semibold text-fg-subtle underline"
                >
                  Back to my bracket
                </button>
                <button
                  type="button"
                  onClick={() => setRevealed(false)}
                  className="text-[12px] font-semibold text-fg-subtle underline"
                >
                  ↺ Replay
                </button>
              </div>
            </Rise>
          </>
        )}
      </div>
    </div>
  );
}
