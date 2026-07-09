"use client";

// Card-stack entry for the bracket — the 1c "Playful" direction. Renders one
// match at a time (PickCard), wired to live Convex teams + per-card persistence
// via picks.savePicks. Replaces the long-scroll BracketForm.

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../convex/_generated/api";
import { Id } from "../convex/_generated/dataModel";
import { SLOTS, slotById, type Round } from "../convex/lib/bracket";
import { matchIsLocked, kickoffAt, formatKickoffET } from "../convex/lib/schedule";
import { cascade, candidates as derivedCandidates } from "../convex/lib/bracketCascade";
import PickCard, { type CardTeam, type DotState, type Mode, type ResultType } from "./PickCard";
import { InfoDialog } from "./InfoDialog";
import { errorMessage } from "@/lib/errors";

type PickState = {
  winner?: string;
  mode: Mode;
  result?: ResultType;
  winnerGoals?: number;
  loserGoals?: number;
  pkWinner?: number;
  pkLoser?: number;
};
type PicksMap = Record<string, PickState>;
type TeamsMap = Record<string, { teamA?: string; teamB?: string }>;

const ROUND_LABEL: Record<Round, string> = {
  R32: "Round of 32",
  R16: "Round of 16",
  QF: "Quarterfinal",
  SF: "Semifinal",
  F: "Final",
  BM: "Bronze Match",
};

function toCode(team: string): string {
  return team.length <= 3 ? team.toUpperCase() : team.slice(0, 3).toUpperCase();
}
const clamp = (n: number) => Math.max(0, Math.min(20, n));

// Scored picks begin at R16; a "#<round>" hash from the dashboard jumps
// straight to that round's first card (R32 is the practice tutorial).
const HASH_ROUND: Record<string, Round> = {
  "#r32": "R32",
  "#r16": "R16",
  "#qf": "QF",
  "#sf": "SF",
  "#f": "F",
  "#bm": "BM",
};
function initialIndex(): number {
  const hash = (typeof window !== "undefined" ? window.location.hash : "").toLowerCase();
  // Exact slot hash ("#qf-2") deep-links to that match's card — used by the
  // dashboard hero to open the next unlocked game directly.
  const slotIdx = SLOTS.findIndex((s) => `#${s.id.toLowerCase()}` === hash);
  if (slotIdx >= 0) return slotIdx;
  const round = HASH_ROUND[hash] ?? "R16";
  return SLOTS.findIndex((s) => s.round === round);
}

const variants = {
  enter: (dir: number) => ({ x: dir > 0 ? 64 : -64, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (dir: number) => ({ x: dir > 0 ? -64 : 64, opacity: 0 }),
};

export default function BracketCardStack() {
  const router = useRouter();
  const [contestantId, setContestantId] = useState<Id<"contestants"> | null>(null);

  useEffect(() => {
    const id = localStorage.getItem("contestantId");
    if (!id) router.replace("/");
    else setContestantId(id as Id<"contestants">);
  }, [router]);

  // Client-side navigation can commit the URL hash after the first render, so
  // re-check it on mount in case the lazy initializer ran too early.
  useEffect(() => {
    setIndex(initialIndex());
  }, []);

  const teams = (useQuery(api.picks.getR32AndR16Teams) ?? {}) as TeamsMap;
  const savedPicks = useQuery(api.picks.getPicks, contestantId ? { contestantId } : "skip");
  const settings = useQuery(api.access.getSettings);
  const savePicks = useMutation(api.picks.savePicks);

  const [picks, setPicks] = useState<PicksMap>({});
  const [index, setIndex] = useState(initialIndex);
  const [dir, setDir] = useState(1);

  useEffect(() => {
    if (savedPicks && savedPicks.length && Object.keys(picks).length === 0) {
      const m: PicksMap = {};
      for (const p of savedPicks) {
        m[p.slot] = {
          winner: p.winner,
          mode: p.mode,
          result: p.result,
          winnerGoals: p.winnerGoals,
          loserGoals: p.loserGoals,
          pkWinner: p.pkWinner,
          pkLoser: p.pkLoser,
        };
      }
      setPicks(m);
    }
  }, [savedPicks]); // eslint-disable-line react-hooks/exhaustive-deps

  const slot = SLOTS[index];
  const round = slot.round as Round;

  function candidatesFor(slotId: string): (string | undefined)[] {
    const real = teams[slotId] ?? {};
    const r = slotById(slotId)?.round;
    if (r === "R32" || r === "R16") return [real.teamA, real.teamB];
    // Later knockout rounds: real teams (auto-advanced from recorded results)
    // win position-by-position; the player's own predicted winners fill any
    // side that isn't decided yet.
    return derivedCandidates(slotId, picks, teams);
  }

  const [aId, bId] = candidatesFor(slot.id);
  const p: PickState = picks[slot.id] ?? { mode: "simple" };
  const locked = matchIsLocked(
    slot.id,
    { r32Locked: !!settings?.r32Locked, r16Locked: !!settings?.r16Locked },
    Date.now(),
  );
  const lockAtMs = kickoffAt(slot.id);
  const ready = !!aId && !!bId;

  // Positional goals derived from winner-relative storage.
  const winnerIsB = p.winner != null && p.winner === bId;
  const goalsA = winnerIsB ? p.loserGoals ?? 0 : p.winnerGoals ?? 0;
  const goalsB = winnerIsB ? p.winnerGoals ?? 0 : p.loserGoals ?? 0;
  const pkA = winnerIsB ? p.pkLoser ?? 0 : p.pkWinner ?? 0;
  const pkB = winnerIsB ? p.pkWinner ?? 0 : p.pkLoser ?? 0;

  function patch(part: Partial<PickState>) {
    setPicks((prev) => ({ ...prev, [slot.id]: { ...(prev[slot.id] ?? { mode: "simple" }), ...part } }));
  }

  function onPick(teamId: string) {
    if (locked) return;
    setPicks((prev) => cascade({ ...prev, [slot.id]: { ...(prev[slot.id] ?? { mode: "simple" }), winner: teamId } }, teams) as PicksMap);
  }

  function setGoals(nextA: number, nextB: number) {
    if (winnerIsB) patch({ winnerGoals: nextB, loserGoals: nextA });
    else patch({ winnerGoals: nextA, loserGoals: nextB });
  }
  function setPk(nextA: number, nextB: number) {
    if (winnerIsB) patch({ pkWinner: nextB, pkLoser: nextA });
    else patch({ pkWinner: nextA, pkLoser: nextB });
  }
  function onGoals(side: "a" | "b", delta: number) {
    if (locked || !p.winner) return;
    setGoals(side === "a" ? clamp(goalsA + delta) : goalsA, side === "b" ? clamp(goalsB + delta) : goalsB);
  }
  function onPkChange(side: "a" | "b", delta: number) {
    if (locked || !p.winner) return;
    setPk(side === "a" ? clamp(pkA + delta) : pkA, side === "b" ? clamp(pkB + delta) : pkB);
  }

  const total = SLOTS.length;
  const complete = useMemo(() => SLOTS.every((s) => picks[s.id]?.winner), [picks]);
  const isLast = index === total - 1;

  // Streak: consecutive completed picks immediately before this card.
  const streak = useMemo(() => {
    let n = 0;
    for (let j = index - 1; j >= 0; j--) {
      if (picks[SLOTS[j].id]?.winner) n++;
      else break;
    }
    return n;
  }, [index, picks]);

  const dots: DotState[] = SLOTS.filter((s) => s.round === round).map((s) =>
    s.id === slot.id ? "current" : picks[s.id]?.winner ? "done" : "upcoming",
  );

  function buildArray() {
    const arr: Array<PickState & { slot: string; winner: string }> = [];
    for (const s of SLOTS) {
      const pk = picks[s.id];
      if (!pk?.winner) continue;
      const isAdv = pk.mode === "advanced";
      arr.push({
        slot: s.id,
        winner: pk.winner,
        mode: pk.mode,
        result: isAdv ? pk.result : undefined,
        winnerGoals: isAdv || s.id === "F" ? pk.winnerGoals : undefined,
        loserGoals: isAdv || s.id === "F" ? pk.loserGoals : undefined,
        pkWinner: isAdv && pk.result === "PK" ? pk.pkWinner : undefined,
        pkLoser: isAdv && pk.result === "PK" ? pk.pkLoser : undefined,
      });
    }
    return arr;
  }

  async function persist(submit: boolean): Promise<boolean> {
    if (!contestantId) return false;
    try {
      await savePicks({ contestantId, picks: buildArray(), submit });
      return true;
    } catch (e: unknown) {
      toast.error(errorMessage(e, "Error saving."));
      return false;
    }
  }

  function goTo(next: number) {
    setDir(next > index ? 1 : -1);
    setIndex(Math.max(0, Math.min(total - 1, next)));
  }

  // Keyboard navigation (desktop): arrow keys page between cards, mirroring
  // the swipe gesture — navigation only, no save.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        goTo(index + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        goTo(index - 1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function onLock() {
    // Read-only / not-ready cards just advance.
    if (locked || !ready) {
      if (!isLast) goTo(index + 1);
      return;
    }
    if (isLast && complete) {
      if (await persist(true)) {
        toast.success("Submitted! Good luck. 🍀");
        router.push("/dashboard");
      }
      return;
    }
    const ok = await persist(false);
    if (ok && !isLast) goTo(index + 1);
    else if (ok) toast.success("Saved.");
  }

  function onDragEnd(_e: unknown, info: PanInfo) {
    if (info.offset.x < -80 && !isLast) goTo(index + 1);
    else if (info.offset.x > 80 && index > 0) goTo(index - 1);
  }

  // CTA state. A saved winner that's no longer on the card (real results
  // replaced a predicted team) doesn't count — the player must re-pick.
  const advancedValid = p.mode !== "advanced" || !!p.result;
  const winnerOnCard = p.winner != null && (p.winner === aId || p.winner === bId);
  const canLock = locked || !ready ? !isLast || false : winnerOnCard && advancedValid;
  const ctaLabel = !ready
    ? "Skip for now →"
    : locked
      ? isLast
        ? "Done"
        : "Next →"
      : isLast && complete
        ? "Submit bracket 🏆"
        : isLast
          ? "Lock it in 🔒"
          : "Lock it in 🔒";

  const notReady = ready
    ? null
    : slot.id === "BM"
      ? "Both semifinal results are needed before the Bronze Match can be picked."
      : round === "R32"
        ? "The organizer hasn't set this matchup yet — check back soon."
        : "Pick the earlier rounds first to unlock this match.";

  const teamA: CardTeam | undefined = aId ? { id: aId, name: aId, code: toCode(aId) } : undefined;
  const teamB: CardTeam | undefined = bId ? { id: bId, name: bId, code: toCode(bId) } : undefined;

  if (settings === undefined || savedPicks === undefined) {
    return <div className="p-10 text-center text-sm text-muted-foreground">Loading…</div>;
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-[460px] flex-col px-3 py-4">
      <header className="mb-3 flex items-center justify-between px-1 text-xs text-muted-foreground">
        <a href="/dashboard" className="underline">← Dashboard</a>
        <span className="flex items-center gap-1">
          Match {index + 1} of {total}
          <InfoDialog title="How scoring works" triggerLabel="How scoring works">
            <div className="flex flex-col gap-3 text-[13px] leading-snug">
              <p>
                <span className="font-semibold">Simple picks</span> earn{" "}
                <span className="font-semibold">+3</span> for every correct
                winner from the Round of 16 on. Simple scoring is what counts
                toward Lauren&apos;s prizes — everyone competes there, whichever
                mode you play.
              </p>
              <p>
                <span className="font-semibold">Advanced picks</span> stack
                bonus points on top: <span className="font-semibold">+2</span>{" "}
                for the right method (full time, extra time, or PKs),{" "}
                <span className="font-semibold">+2</span> for the exact score,
                and <span className="font-semibold">+3</span> more for nailing a
                PK-shootout score. Bonus points count toward bragging rights…
                and maybe a little more. 👀
              </p>
              <p className="text-muted-foreground">
                The Round of 32 is a free practice round — it&apos;s worth 0
                points.
              </p>
            </div>
          </InfoDialog>
        </span>
      </header>

      <div className="relative flex-1 overflow-hidden">
        <AnimatePresence custom={dir} mode="popLayout" initial={false}>
          <motion.div
            key={slot.id}
            custom={dir}
            variants={variants}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ type: "spring", stiffness: 300, damping: 30 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.2}
            onDragEnd={onDragEnd}
          >
            <PickCard
              roundLabel={ROUND_LABEL[round]}
              tutorial={round === "R32"}
              lockHint={
                lockAtMs != null
                  ? locked
                    ? "Locked 🔒"
                    : `Locks ${formatKickoffET(lockAtMs)}`
                  : undefined
              }
              streak={streak}
              dots={dots}
              prompt="Tap your winner"
              teamA={teamA}
              teamB={teamB}
              notReady={notReady}
              locked={locked}
              winner={p.winner}
              mode={p.mode}
              result={p.result}
              goalsA={goalsA}
              goalsB={goalsB}
              pkA={pkA}
              pkB={pkB}
              ctaLabel={ctaLabel}
              canLock={canLock}
              onPick={onPick}
              onMode={(m) => patch({ mode: m })}
              onResult={(r) => patch({ result: r })}
              onGoals={onGoals}
              onPk={onPkChange}
              onLock={onLock}
            />
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="mt-3 flex items-center justify-between px-1 text-xs text-muted-foreground">
        <button
          type="button"
          onClick={() => goTo(index - 1)}
          disabled={index === 0}
          className="underline disabled:opacity-30"
        >
          ‹ Back
        </button>
        <a href="/leaderboard" className="underline">Leaderboard</a>
        <button
          type="button"
          onClick={() => goTo(index + 1)}
          disabled={isLast}
          className="underline disabled:opacity-30"
        >
          Next ›
        </button>
      </div>
      <p className="mt-2 hidden text-center text-[11px] text-muted-foreground/70 sm:block">
        Tip: use ← → arrow keys to browse matches
      </p>
    </main>
  );
}
