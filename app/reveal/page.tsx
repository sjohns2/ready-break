"use client";

// Tutorial scoring reveal — direction 1a "Scorecard" from the dark-mode +
// scoring handoff. One finished R32 (practice) match at a time: the player's
// stored prediction, a Reveal CTA, then the actual final, an itemized
// breakdown, and a count-up reward banner. Confetti fires on an exact call.

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import { chipGradient } from "../../components/PickCard";
import { Confetti, useCountUp } from "../../components/RevealFx";
import {
  markRevealed,
  readRevealedSlots,
  resultLabel,
  revealScore,
} from "@/lib/reveal";

function toCode(team: string): string {
  return team.length <= 3 ? team.toUpperCase() : team.slice(0, 3).toUpperCase();
}

/* ── Small pieces ────────────────────────────────────────────────────────── */

function FlagTile({ code }: { code: string }) {
  return (
    <div
      className="flex h-11 w-11 items-center justify-center rounded-[13px] border-2 border-white/60 text-[11px] font-extrabold text-white/95"
      style={{ background: chipGradient(code) }}
    >
      {code}
    </div>
  );
}

function TeamCol({ team, picked }: { team: string; picked: boolean }) {
  const code = toCode(team);
  return (
    <div className="flex flex-col items-center gap-1.5">
      <FlagTile code={code} />
      <span
        className={`font-display text-sm font-semibold ${
          picked ? "text-primary-soft" : "text-muted-foreground"
        }`}
      >
        {code}
      </span>
    </div>
  );
}

/* ── Page ────────────────────────────────────────────────────────────────── */

export default function RevealPage() {
  const router = useRouter();
  const [contestantId, setContestantId] = useState<Id<"contestants"> | null>(null);

  useEffect(() => {
    const id = localStorage.getItem("contestantId");
    if (!id) router.replace("/join");
    else setContestantId(id as Id<"contestants">);
  }, [router]);

  const picks = useQuery(
    api.picks.getPicks,
    contestantId ? { contestantId } : "skip",
  );
  const finished = useQuery(api.picks.getFinishedResults);

  // Finished tutorial matches the player actually picked, in match order.
  // This page is the R32 practice reveal; scored rounds get the daily recap.
  const items = useMemo(() => {
    if (!picks || !finished) return [];
    const pickBySlot = new Map(picks.map((p) => [p.slot, p]));
    return finished
      .filter((res) => res.slot.startsWith("R32-"))
      .flatMap((res) => {
        const pick = pickBySlot.get(res.slot);
        return pick?.winner ? [{ slot: res.slot, pick, res }] : [];
      })
      .sort(
        (a, b) =>
          Number(a.slot.replace("R32-", "")) - Number(b.slot.replace("R32-", "")),
      );
  }, [picks, finished]);

  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [burst, setBurst] = useState(0);

  // Start on the first reveal this device hasn't watched yet.
  const initialized = useRef(false);
  useEffect(() => {
    if (initialized.current || items.length === 0) return;
    initialized.current = true;
    const seen = new Set(readRevealedSlots());
    const first = items.findIndex((it) => !seen.has(it.slot));
    if (first > 0) setIdx(first);
  }, [items]);

  if (!contestantId || picks === undefined || finished === undefined) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Loading…</div>;
  }

  if (items.length === 0) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
        <span className="text-4xl">🎯</span>
        <h1 className="font-display text-[20px] font-bold text-foreground">
          No tutorial results yet
        </h1>
        <p className="text-[13px] font-semibold text-muted-foreground">
          Once a Round of 32 match you picked wraps up, come back here to see
          how your practice pick would have scored.
        </p>
        <Link href="/dashboard" className="mt-2 text-sm text-muted-foreground underline">
          ← Back to dashboard
        </Link>
      </main>
    );
  }

  const item = items[Math.min(idx, items.length - 1)];
  const { pick, res } = item;
  const matchNo = item.slot.replace("R32-", "");
  const isLast = idx >= items.length - 1;

  const teamA = res.teamA ?? "TBD";
  const teamB = res.teamB ?? "TBD";

  // Positional (teamA-side / teamB-side) goals from winner-relative storage.
  const pickWinnerIsB = pick.winner === teamB;
  const hasPickScore = pick.mode === "advanced" && pick.winnerGoals != null;
  const pickGoalsA = pickWinnerIsB ? pick.loserGoals : pick.winnerGoals;
  const pickGoalsB = pickWinnerIsB ? pick.winnerGoals : pick.loserGoals;

  const resWinnerIsB = res.winner === teamB;
  const hasResScore = res.winnerGoals != null;
  const resGoalsA = resWinnerIsB ? res.loserGoals : res.winnerGoals;
  const resGoalsB = resWinnerIsB ? res.winnerGoals : res.loserGoals;

  const score = revealScore(pick, res);

  function goNext() {
    setRevealed(false);
    setIdx((i) => Math.min(i + 1, items.length - 1));
  }

  function onReveal() {
    setRevealed(true);
    markRevealed(item.slot);
    if (score.isExact) setBurst((b) => b + 1);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-4 px-4 pb-8 pt-3">
      <Confetti burst={burst} />

      <header className="flex items-center justify-between text-xs text-muted-foreground">
        <Link href="/dashboard" className="underline">
          ← Dashboard
        </Link>
        <span>
          Reveal {Math.min(idx + 1, items.length)} of {items.length}
        </span>
      </header>

      {/* Round tag row */}
      <div className="flex items-center gap-2.5">
        <span className="rounded-full border border-dashed border-amber/60 bg-amber-tint px-2.5 py-1 font-display text-[9px] font-bold uppercase tracking-[0.08em] text-amber-ink">
          🎯 R32 · Tutorial
        </span>
        <span className="text-[11px] font-bold text-fg-subtle">
          Practice — unscored
        </span>
      </div>

      <h1 className="font-display text-[22px] font-bold leading-tight text-foreground">
        Match {matchNo} — how&apos;d you do?
      </h1>

      {/* Prediction card */}
      <div className="rounded-[20px] border border-border bg-card p-[15px]">
        <div className="font-display text-[10px] font-bold uppercase tracking-[0.1em] text-fg-subtle">
          Your prediction
        </div>
        <div className="mt-3 flex items-center justify-center gap-6">
          <TeamCol team={teamA} picked={pick.winner === teamA} />
          <span className="font-display text-[30px] font-bold text-foreground">
            {hasPickScore ? `${pickGoalsA} – ${pickGoalsB}` : "vs"}
          </span>
          <TeamCol team={teamB} picked={pick.winner === teamB} />
        </div>
        <div className="mt-3.5 rounded-full bg-muted py-1.5 text-center font-display text-[10px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
          {pick.mode === "advanced" && pick.result
            ? `${resultLabel(pick.result)} · ${toCode(pick.winner)} to win`
            : `${toCode(pick.winner)} to win`}
        </div>
      </div>

      {!revealed ? (
        <>
          <button
            type="button"
            onClick={onReveal}
            className="w-full rounded-[16px] bg-primary p-[15px] font-display text-base font-semibold text-primary-foreground shadow-[var(--shadow-glow)] transition-transform active:scale-[0.98]"
          >
            🎯 Reveal the real result
          </button>
          <p className="-mt-1.5 text-center text-[11.5px] font-semibold text-fg-subtle">
            The match is over — see how your pick scored
          </p>
        </>
      ) : (
        <>
          {/* Actual final */}
          <div className="rounded-[20px] border-2 border-secondary bg-card p-[15px] shadow-[0_8px_22px_var(--teal-tint)]">
            <div className="flex items-center justify-between">
              <span className="font-display text-[10px] font-bold uppercase tracking-[0.1em] text-secondary">
                Actual final
              </span>
              {score.isExact ? (
                <span className="rounded-full bg-secondary px-2 py-0.5 font-display text-[9px] font-bold uppercase tracking-[0.06em] text-secondary-foreground">
                  You nailed it
                </span>
              ) : score.total > 0 ? (
                <span className="rounded-full bg-teal-tint px-2 py-0.5 font-display text-[9px] font-bold uppercase tracking-[0.06em] text-secondary">
                  Points earned
                </span>
              ) : null}
            </div>
            <div className="mt-2.5 text-center font-display text-[30px] font-bold leading-none">
              <span className={res.winner === teamA ? "text-primary-soft" : "text-muted-foreground"}>
                {toCode(teamA)}
              </span>{" "}
              <span className="text-foreground">
                {hasResScore ? `${resGoalsA} – ${resGoalsB}` : "beat"}
              </span>{" "}
              <span className={res.winner === teamB ? "text-primary-soft" : "text-muted-foreground"}>
                {toCode(teamB)}
              </span>
            </div>
            {res.result && (
              <div className="mt-1.5 text-center text-[12px] font-semibold text-fg-subtle">
                {resultLabel(res.result)}
                {res.result === "PK" && res.pkWinner != null
                  ? ` · ${res.pkWinner}–${res.pkLoser} on pens`
                  : ""}
              </div>
            )}
          </div>

          {/* Breakdown */}
          {score.lines.length > 0 ? (
            <div className="flex flex-col gap-2">
              {score.lines.map((line) => (
                <div key={line.label} className="flex items-center gap-2.5">
                  <span className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-teal-tint text-[12px] font-bold text-secondary">
                    ✓
                  </span>
                  <span className="flex-1 text-[13px] font-semibold text-foreground">
                    {line.label}
                  </span>
                  <span className="font-display text-[15px] font-bold text-secondary">
                    +{line.pts}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-center text-[13px] font-semibold text-muted-foreground">
              No points this time — {toCode(res.winner ?? "")} got away. 😅
            </p>
          )}

          {/* Reward banner */}
          <RewardBanner total={score.total} isExact={score.isExact} />

          <button
            type="button"
            onClick={() => setRevealed(false)}
            className="text-center text-[12px] font-semibold text-fg-subtle underline"
          >
            ↺ Replay reveal
          </button>

          {isLast ? (
            <Link
              href="/dashboard"
              className="w-full rounded-[16px] bg-primary p-[15px] text-center font-display text-base font-semibold text-primary-foreground shadow-[var(--shadow-glow)] transition-transform active:scale-[0.98]"
            >
              Back to your bracket →
            </Link>
          ) : (
            <button
              type="button"
              onClick={goNext}
              className="w-full rounded-[16px] bg-primary p-[15px] font-display text-base font-semibold text-primary-foreground shadow-[var(--shadow-glow)] transition-transform active:scale-[0.98]"
            >
              Next match →
            </button>
          )}
        </>
      )}
    </main>
  );
}

function RewardBanner({ total, isExact }: { total: number; isExact: boolean }) {
  const shown = useCountUp(total, true);
  const message = isExact
    ? "Perfect call! 🎯"
    : total > 0
      ? "Nice pick! 👏"
      : "Next one's yours 💪";
  return (
    <div className="rounded-[20px] border border-secondary/30 bg-teal-tint px-4 py-5 text-center">
      <div className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-fg-subtle">
        You would have scored
      </div>
      <div className="font-display text-[56px] font-bold leading-none text-secondary">
        {shown}
      </div>
      <div className="font-display text-[11px] font-bold uppercase tracking-[0.08em] text-fg-subtle">
        Points
      </div>
      <div className="mt-1.5 font-display text-base font-semibold text-foreground">
        {message}
      </div>
    </div>
  );
}
