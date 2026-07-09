// Tutorial scoring reveal — shared logic (design_handoff_dark_mode_and_scoring,
// Feature 2). Computes the hypothetical score a practice (R32) pick would have
// earned under the real scoring rules, plus the per-criterion breakdown that
// the reveal screen itemizes.

import {
  pickPoints,
  type PickLike,
  type ResultLike,
} from "../convex/lib/scoring";

export type RevealLine = { label: string; pts: number };

export type RevealScore = {
  total: number;
  /** Earned criteria, in display order. */
  lines: RevealLine[];
  /** Every applicable criterion earned — gates the confetti. */
  isExact: boolean;
};

const RESULT_LABEL: Record<string, string> = {
  FT: "Full time",
  AET: "Extra time",
  PK: "Penalties",
};

export function resultLabel(r?: string): string {
  return r ? (RESULT_LABEL[r] ?? r) : "";
}

// Points + breakdown for one pick vs. one result. The scoring formula is the
// same for every round except R32 (always zero), so evaluating as "R16" gives
// both the real points for scored rounds (daily recap) and the would-have
// points for tutorial picks (/reveal).
export function revealScore(pick: PickLike, res: ResultLike): RevealScore {
  const pts = pickPoints(pick, res, "R16");
  const lines: RevealLine[] = [];
  if (pts.winner > 0) lines.push({ label: "Correct winner", pts: pts.winner });
  if (pts.method > 0)
    lines.push({
      label: `Result type · ${resultLabel(res.result)}`,
      pts: pts.method,
    });
  if (pts.score > 0)
    lines.push({
      label: `Exact score · ${res.winnerGoals}–${res.loserGoals}`,
      pts: pts.score,
    });
  if (pts.pkScore > 0)
    lines.push({
      label: `PK score · ${res.pkWinner}–${res.pkLoser}`,
      pts: pts.pkScore,
    });
  const total = pts.winner + pts.method + pts.score + pts.pkScore;
  const isExact =
    pick.mode === "advanced"
      ? pts.winner > 0 &&
        pts.method > 0 &&
        pts.score > 0 &&
        (res.result !== "PK" || pts.pkScore > 0)
      : pts.winner > 0;
  return { total, lines, isExact };
}

// Trailing run of perfect calls, ending at the most recent finished match —
// powers the daily recap's "N perfect practice picks in a row" streak card.
export function trailingExactStreak(
  items: { pick: PickLike; res: ResultLike }[],
): number {
  let n = 0;
  for (let i = items.length - 1; i >= 0; i--) {
    if (revealScore(items[i].pick, items[i].res).isExact) n++;
    else break;
  }
  return n;
}

// localStorage bookkeeping: which tutorial reveals this device has watched.
const REVEALED_KEY = "revealedR32Slots";

export function readRevealedSlots(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(REVEALED_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function markRevealed(slot: string) {
  if (typeof window === "undefined") return;
  const cur = new Set(readRevealedSlots());
  cur.add(slot);
  localStorage.setItem(REVEALED_KEY, JSON.stringify([...cur]));
}

// The daily recap takeover shows at most once per (local) day.
const RECAP_KEY = "dailyRecapDay";

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function recapShownToday(): boolean {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(RECAP_KEY) === todayKey();
}

export function markRecapShown() {
  if (typeof window === "undefined") return;
  localStorage.setItem(RECAP_KEY, todayKey());
}
