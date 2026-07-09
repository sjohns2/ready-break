"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import { ProgressRing } from "../components/ProgressRing";
import { RoundProgressCards } from "../components/RoundProgressCards";
import { InfoDialog } from "../../components/InfoDialog";
import { initialsOf } from "@/lib/players";
import {
  readRevealedSlots,
  recapShownToday,
  trailingExactStreak,
} from "@/lib/reveal";
import { DailyRecap, type RecapItem } from "../../components/DailyRecap";
import { SLOT_IDS, feederSlots, slotById } from "../../convex/lib/bracket";
import {
  KICKOFFS,
  nextKickoffAfter,
  formatKickoffET,
} from "../../convex/lib/schedule";

function readContestantId(): Id<"contestants"> | null {
  if (typeof window === "undefined") return null;
  const id = localStorage.getItem("contestantId");
  return id as Id<"contestants"> | null;
}

function formatRemaining(ms: number): string {
  if (ms <= 0) return "locked";
  const sec = Math.floor(ms / 1000);
  const days = Math.floor(sec / 86_400);
  const hours = Math.floor((sec % 86_400) / 3_600);
  const mins = Math.floor((sec % 3_600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

// Per-match lock schedule rendered in the "When picks lock" dialog: real
// kickoff times, grouped by round, in ET.
const ROUND_NAMES: Record<string, string> = {
  R16: "Round of 16",
  QF: "Quarterfinals",
  SF: "Semifinals",
  BM: "Bronze Match",
  F: "Final",
};
const LOCK_SCHEDULE = Object.entries(KICKOFFS)
  .sort(([, a], [, b]) => a - b)
  .map(([slotId, at]) => ({
    round: `${ROUND_NAMES[slotById(slotId)?.round ?? ""] ?? slotId} · ${slotId}`,
    when: formatKickoffET(at),
  }));

// Slots that count toward the score: R16(8) + QF(4) + SF(2) + Final champion(1).
const SCORED_TOTAL = 15;
const SCORED_SLOTS = [
  ...Array.from({ length: 8 }, (_, i) => `R16-${i + 1}`),
  ...Array.from({ length: 4 }, (_, i) => `QF-${i + 1}`),
  ...Array.from({ length: 2 }, (_, i) => `SF-${i + 1}`),
  "F",
];

export default function DashboardPage() {
  const router = useRouter();
  const contestantId = readContestantId();

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!readContestantId()) router.replace("/join");
  }, [router]);

  // Daily recap takeover (1b): due when it hasn't been shown today. Checked in
  // an effect so the server render and first client render agree.
  const [recapDue, setRecapDue] = useState(false);
  const [recapClosed, setRecapClosed] = useState(false);
  useEffect(() => {
    setRecapDue(!recapShownToday());
  }, []);

  const contestant = useQuery(
    api.access.getContestant,
    contestantId ? { contestantId } : "skip",
  );
  const picks = useQuery(
    api.picks.getPicks,
    contestantId ? { contestantId } : "skip",
  );
  const settings = useQuery(api.access.getSettings);
  const boards = useQuery(api.leaderboard.leaderboards);
  const finishedResults = useQuery(api.picks.getFinishedResults);
  const matchTeams = useQuery(api.picks.getR32AndR16Teams);

  if (!contestantId) return null;

  if (!contestant) {
    return <div className="p-6 text-muted-foreground">Loading…</div>;
  }

  const allPicks = picks ?? [];
  const isAdvanced = allPicks.some((p) => p.mode === "advanced");

  const pickedCount = allPicks.filter(
    (p) => SCORED_SLOTS.includes(p.slot) && p.winner,
  ).length;

  // The hero targets the next match that hasn't locked yet: the soonest future
  // kickoff, unless the r16Locked emergency switch has locked everything.
  const nextKick = nextKickoffAfter(now);
  const nextOpen = settings?.r16Locked ? null : nextKick;
  const nextOpenSlot = nextOpen ? slotById(nextOpen.slotId) : undefined;
  const nextOpenPick = nextOpen
    ? allPicks.find((p) => p.slot === nextOpen.slotId && p.winner)
    : undefined;

  // Actual matchup for a slot: seeded teams (R16/BM) when the organizer has
  // set them, otherwise derived from recorded feeder results — winners feed
  // QF/SF/F; SF losers feed the Bronze Match.
  const resultBySlot = new Map((finishedResults ?? []).map((r) => [r.slot, r]));
  function actualTeam(feederId: string, wantLoser: boolean): string | undefined {
    const r = resultBySlot.get(feederId);
    if (!r?.winner) return undefined;
    return wantLoser ? (r.winner === r.teamA ? r.teamB : r.teamA) : r.winner;
  }
  function matchupFor(slotId: string): string | null {
    const direct = matchTeams?.[slotId];
    if (direct?.teamA && direct?.teamB) return `${direct.teamA} vs ${direct.teamB}`;
    const feeders = feederSlots(slotId);
    if (!feeders) return null;
    const wantLoser = slotId === "BM";
    const a = actualTeam(feeders[0], wantLoser);
    const b = actualTeam(feeders[1], wantLoser);
    return a && b ? `${a} vs ${b}` : null;
  }

  const heroMatchup = nextOpen ? matchupFor(nextOpen.slotId) : null;
  const heroTitle = nextOpen
    ? heroMatchup ?? nextOpenSlot?.label ?? nextOpen.slotId
    : "All picks locked";

  const countdown =
    nextKick === null
      ? "all matches kicked off"
      : nextOpen === null
        ? "picks locked by the organizer"
        : `locks in ${formatRemaining(nextOpen.at - now)}`;

  const simpleRank =
    boards?.simple.findIndex((r) => r.contestantId === contestantId) ?? -1;
  const rankLabel = simpleRank >= 0 ? `#${simpleRank + 1} · Simple` : "Unranked";

  const eligibleAwards = 1 + (isAdvanced ? 1 : 0);

  const initials = initialsOf(
    `${contestant.firstName} ${contestant.lastName}`.trim(),
  );

  // Finished matches this player picked, split by purpose (watched reveals
  // are tracked per device):
  //  - R32 (tutorial, unscored) → the "results are in" banner + /reveal page.
  //  - Scored rounds (R16 onward) → the once-a-day recap takeover.
  const revealedSlots = new Set(readRevealedSlots());
  const pickBySlot = new Map(allPicks.filter((p) => p.winner).map((p) => [p.slot, p]));
  const finishedItems: RecapItem[] = (finishedResults ?? [])
    .flatMap((res) => {
      const pick = pickBySlot.get(res.slot);
      return pick ? [{ slot: res.slot, pick, res }] : [];
    })
    .sort((a, b) => SLOT_IDS.indexOf(a.slot) - SLOT_IDS.indexOf(b.slot));
  const pendingReveals = finishedItems.filter(
    (it) => it.slot.startsWith("R32-") && !revealedSlots.has(it.slot),
  ).length;
  const scoredItems = finishedItems.filter((it) => !it.slot.startsWith("R32-"));
  const scoredPending = scoredItems.filter((it) => !revealedSlots.has(it.slot));
  const showRecap = recapDue && !recapClosed && scoredPending.length > 0;

  return (
    <main className="mx-auto flex max-w-md flex-col gap-4 px-4 pb-8 pt-3">
      {showRecap && (
        <DailyRecap
          firstName={contestant.firstName}
          items={scoredPending}
          streak={trailingExactStreak(scoredItems)}
          onClose={() => setRecapClosed(true)}
        />
      )}
      {/* Greeting */}
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="font-display text-[25px] font-bold leading-[1.05] text-foreground">
            Hey, {contestant.firstName}! ⚽
          </h1>
          <p className="mt-1 text-[12.5px] font-semibold text-muted-foreground">
            {contestant.submitted
              ? "Bracket locked in · you're all set"
              : "Draft saved · keep going to lock R16"}
          </p>
        </div>
        <div className="flex h-[42px] w-[42px] flex-shrink-0 items-center justify-center rounded-full bg-primary font-display text-base font-bold text-primary-foreground shadow-[var(--shadow-glow)]">
          {initials}
        </div>
      </div>

      {/* Hero: next unlocked game + progress + primary CTA */}
      <div className="rounded-[24px] bg-gradient-to-br from-hero to-hero-2 p-[18px] pb-4 shadow-[var(--shadow-lift)]">
        <div className="flex items-start justify-between gap-3.5">
          <div className="flex-1">
            <div className="flex items-center gap-1">
              <span className="font-display text-[10px] font-bold uppercase tracking-[0.1em] text-amber">
                ⏱ Next game
              </span>
              <InfoDialog
                title="When picks lock"
                triggerLabel="See the full lock schedule"
                triggerClassName="h-5 w-5 text-white/55 hover:text-white"
              >
                <div className="flex flex-col">
                  {LOCK_SCHEDULE.map((row) => (
                    <div
                      key={row.round}
                      className="flex items-baseline justify-between gap-3 border-b border-border-soft py-2 last:border-0"
                    >
                      <span className="font-display text-[13.5px] font-semibold text-foreground">
                        {row.round}
                      </span>
                      <span className="text-[12px] font-bold text-muted-foreground">
                        {row.when}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-[11.5px] text-muted-foreground">
                  Each match locks at its own kickoff — you can update any
                  pick until its game starts.
                </p>
              </InfoDialog>
            </div>
            <div className="mt-[7px] font-display text-[21px] font-bold leading-[1.05] text-white">
              {heroTitle}
            </div>
            {heroMatchup && nextOpenSlot && (
              <div className="mt-1 text-[11px] font-bold text-white/60">
                {nextOpenSlot.label}
              </div>
            )}
            <div className="mt-0.5 font-display text-sm font-semibold text-[#FF8488]">
              {countdown}
            </div>
            {nextOpenPick && (
              <div className="mt-1 text-[11.5px] font-semibold text-white/75">
                Your pick: {nextOpenPick.winner}
              </div>
            )}
          </div>
          <ProgressRing picked={pickedCount} total={SCORED_TOTAL} />
        </div>
        <Link
          href={nextOpen ? `/bracket#${nextOpen.slotId.toLowerCase()}` : "/bracket"}
          className="mt-[15px] flex items-center justify-center gap-2 rounded-[15px] bg-primary p-3.5 font-display text-base font-semibold text-primary-foreground shadow-[var(--shadow-glow)] transition-transform active:scale-[0.98]"
        >
          {nextOpen === null
            ? "Review your bracket →"
            : nextOpenPick
              ? "Update your pick →"
              : "Make your pick →"}
        </Link>
      </div>

      {/* Secondary actions */}
      <div className="flex gap-3">
        <Link
          href="/leaderboard"
          className="flex flex-1 items-center gap-2.5 rounded-2xl border-2 border-secondary/25 bg-card p-3.5"
        >
          <span className="flex h-[34px] w-[34px] items-center justify-center rounded-xl bg-teal-tint text-[17px]">
            🏆
          </span>
          <span className="min-w-0">
            <span className="block font-display text-sm font-semibold leading-none text-foreground">
              Leaderboard
            </span>
            <span className="mt-0.5 block truncate text-[11px] font-bold text-secondary">
              {rankLabel}
            </span>
          </span>
        </Link>
        <Link
          href="/leaderboard"
          className="flex flex-1 items-center gap-2.5 rounded-2xl border-2 border-border bg-card p-3.5"
        >
          <span className="flex h-[34px] w-[34px] items-center justify-center rounded-xl bg-primary-tint text-[17px]">
            🎖️
          </span>
          <span className="min-w-0">
            <span className="block font-display text-sm font-semibold leading-none text-foreground">
              Awards
            </span>
            <span className="mt-0.5 block text-[11px] font-bold text-muted-foreground">
              {eligibleAwards} eligible
            </span>
          </span>
        </Link>
      </div>

      {/* Tutorial results ready to reveal */}
      {pendingReveals > 0 && (
        <Link
          href="/reveal"
          className="flex items-center gap-3 rounded-2xl border-2 border-secondary/40 bg-teal-tint px-3.5 py-3"
        >
          <span className="text-lg">🎉</span>
          <span className="flex-1">
            <span className="block font-display text-[13.5px] font-semibold leading-[1.1] text-foreground">
              Tutorial results are in!
            </span>
            <span className="mt-px block text-[11px] font-semibold text-muted-foreground">
              {pendingReveals} practice {pendingReveals === 1 ? "pick" : "picks"} ready
              to reveal · see how you&apos;d have scored
            </span>
          </span>
          <span className="font-display text-lg font-semibold text-secondary">→</span>
        </Link>
      )}

      {/* R32 tutorial banner */}
      <Link
        href="/bracket#r32"
        className="flex items-center gap-3 rounded-2xl border border-dashed border-amber/60 bg-amber-tint px-3.5 py-3"
      >
        <span className="text-lg">🎯</span>
        <span className="flex-1">
          <span className="block font-display text-[13.5px] font-semibold leading-[1.1] text-amber-ink">
            Round of 32 — free tutorial
          </span>
          <span className="mt-px block text-[11px] font-semibold text-muted-foreground">
            Practice picks · doesn&apos;t affect your score
          </span>
        </span>
        <span className="font-display text-lg font-semibold text-amber-ink">→</span>
      </Link>

      {/* Bracket map header */}
      <div className="mt-0.5 flex items-baseline justify-between">
        <h2 className="font-display text-[17px] font-semibold text-foreground">
          Your bracket map
        </h2>
        <span className="text-[11px] font-bold text-muted-foreground">
          {pickedCount}/{SCORED_TOTAL} scored
        </span>
      </div>

      <RoundProgressCards picks={allPicks} r16ForceLocked={!!settings?.r16Locked} />
    </main>
  );
}
