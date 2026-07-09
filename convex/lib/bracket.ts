// Shared, framework-agnostic bracket definitions.
// IMPORTANT: keep this file free of any convex/server or next imports so that
// both the Convex backend and the Next.js frontend can import it.

export type Round = "R32" | "R16" | "QF" | "SF" | "F" | "BM";

// Per-pick bonus constants (ADR 0010). The winner-correct award (3 pts) is
// inline in scoring.ts — it doesn't depend on round.
export const ADV_METHOD_BONUS = 2; // was 1
export const ADV_EXACT_SCORE_BONUS = 2; // unchanged
export const ADV_PK_SCORE_BONUS = 3; // new, gated on score-correctness

export type Slot = {
  id: string;
  round: Round;
  label: string;
  // Winner auto-advances into `feeds`. The loser of an SF slot auto-advances
  // into `loserFeeds` (the Bronze Match); see ADR 0009.
  feeds?: string;
  loserFeeds?: string;
};

// 2026 bracket: R32 (16) -> R16 (8) -> QF (4) -> SF (2) -> F (1) -> BM (1).
// BM is fed by the losers of SF-1 and SF-2 (admin recorded via setResult).
export const SLOTS: Slot[] = [
  { id: "R32-1",  round: "R32", label: "Round of 32 · Match 1"  },
  { id: "R32-2",  round: "R32", label: "Round of 32 · Match 2"  },
  { id: "R32-3",  round: "R32", label: "Round of 32 · Match 3"  },
  { id: "R32-4",  round: "R32", label: "Round of 32 · Match 4"  },
  { id: "R32-5",  round: "R32", label: "Round of 32 · Match 5"  },
  { id: "R32-6",  round: "R32", label: "Round of 32 · Match 6"  },
  { id: "R32-7",  round: "R32", label: "Round of 32 · Match 7"  },
  { id: "R32-8",  round: "R32", label: "Round of 32 · Match 8"  },
  { id: "R32-9",  round: "R32", label: "Round of 32 · Match 9"  },
  { id: "R32-10", round: "R32", label: "Round of 32 · Match 10" },
  { id: "R32-11", round: "R32", label: "Round of 32 · Match 11" },
  { id: "R32-12", round: "R32", label: "Round of 32 · Match 12" },
  { id: "R32-13", round: "R32", label: "Round of 32 · Match 13" },
  { id: "R32-14", round: "R32", label: "Round of 32 · Match 14" },
  { id: "R32-15", round: "R32", label: "Round of 32 · Match 15" },
  { id: "R32-16", round: "R32", label: "Round of 32 · Match 16" },
  { id: "R16-1", round: "R16", label: "Round of 16 · Match 1", feeds: "QF-1" },
  { id: "R16-2", round: "R16", label: "Round of 16 · Match 2", feeds: "QF-1" },
  { id: "R16-3", round: "R16", label: "Round of 16 · Match 3", feeds: "QF-2" },
  { id: "R16-4", round: "R16", label: "Round of 16 · Match 4", feeds: "QF-2" },
  { id: "R16-5", round: "R16", label: "Round of 16 · Match 5", feeds: "QF-3" },
  { id: "R16-6", round: "R16", label: "Round of 16 · Match 6", feeds: "QF-3" },
  { id: "R16-7", round: "R16", label: "Round of 16 · Match 7", feeds: "QF-4" },
  { id: "R16-8", round: "R16", label: "Round of 16 · Match 8", feeds: "QF-4" },
  { id: "QF-1", round: "QF", label: "Quarterfinal 1", feeds: "SF-1" },
  { id: "QF-2", round: "QF", label: "Quarterfinal 2", feeds: "SF-1" },
  { id: "QF-3", round: "QF", label: "Quarterfinal 3", feeds: "SF-2" },
  { id: "QF-4", round: "QF", label: "Quarterfinal 4", feeds: "SF-2" },
  { id: "SF-1", round: "SF", label: "Semifinal 1", feeds: "F", loserFeeds: "BM" },
  { id: "SF-2", round: "SF", label: "Semifinal 2", feeds: "F", loserFeeds: "BM" },
  { id: "F", round: "F", label: "Final" },
  { id: "BM", round: "BM", label: "3rd-place match (Bronze)" },
];

export const SLOT_IDS = SLOTS.map((s) => s.id);
export const slotById = (id: string) => SLOTS.find((s) => s.id === id);

// For a given slot, which two slots feed into it (in [teamA, teamB] order).
// R32 slots return null (they don't feed anything).
// BM: SF slots feed BM via loserFeeds (the loser, not the winner).
export function feederSlots(slotId: string): [string, string] | null {
  let feeders = SLOTS.filter((s) => s.feeds === slotId).map((s) => s.id);
  if (feeders.length === 0) {
    feeders = SLOTS.filter((s) => s.loserFeeds === slotId).map((s) => s.id);
  }
  if (feeders.length !== 2) return null;
  return [feeders[0], feeders[1]];
}
