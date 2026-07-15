import { query } from "./_generated/server";
import { SLOT_IDS, slotById } from "./lib/bracket";
import {
  pickPoints,
  type PickLike,
  type ResultLike,
} from "./lib/scoring";

type ContestantRow = {
  _id: string;
  firstName: string;
  lastName: string;
  submitted: boolean;
};

type PickRow = {
  contestantId: string;
  slot: string;
  winner?: string;
  mode?: "simple" | "advanced";
  result?: "FT" | "AET" | "PK";
  winnerGoals?: number;
  loserGoals?: number;
  pkWinner?: number;
  pkLoser?: number;
};

type ResultRow = {
  slot: string;
  winner?: string;
  result?: "FT" | "AET" | "PK";
  winnerGoals?: number;
  loserGoals?: number;
  pkWinner?: number;
  pkLoser?: number;
};

type Row = {
  contestantId: string;
  name: string;
  submitted: boolean;
  isAdvanced: boolean;
  winner: number;
  method: number;
  score: number;
  pkScore: number;
  simplePoints: number;
  advancedPoints: number;
  exactCount: number;
  methodCount: number;
  finalTiebreakError: number | null;
};

const TIE_INF = Number.POSITIVE_INFINITY;

export const leaderboards = query({
  args: {},
  handler: async (ctx) => {
    const contestants = await ctx.db.query("contestants").collect();
    const allPicks = await ctx.db.query("picks").collect();
    const allResults = await ctx.db.query("results").collect();

    const resBySlot = new Map<string, ResultRow>();
    for (const r of allResults) {
      resBySlot.set((r as unknown as ResultRow).slot, r as unknown as ResultRow);
    }

    const picksByContestant = new Map<string, PickRow[]>();
    for (const p of allPicks) {
      const row = p as unknown as PickRow;
      const list = picksByContestant.get(row.contestantId) ?? [];
      list.push(row);
      picksByContestant.set(row.contestantId, list);
    }

    const rows: Row[] = [];
    for (const c of contestants) {
      const contestant = c as unknown as ContestantRow;
      const picks = picksByContestant.get(contestant._id) ?? [];
      const pickBySlot = new Map<string, PickRow>();
      for (const p of picks) pickBySlot.set(p.slot, p);

      let winner = 0;
      let method = 0;
      let score = 0;
      let pkScore = 0;
      let exactCount = 0;
      let methodCount = 0;
      let finalTiebreakError: number | null = null;

      const isAdvanced = picks.some((p) => p.mode === "advanced");

      for (const slot of SLOT_IDS) {
        const res = resBySlot.get(slot);
        // Skeleton rows exist for every slot from setup onward — only a
        // recorded winner marks a match as actually played and scorable.
        if (!res?.winner) continue;
        const round = slotById(slot)?.round;
        if (!round || round === "R32") continue;
        const pick = pickBySlot.get(slot);
        if (!pick) continue;

        const pts = pickPoints(
          pick as unknown as PickLike,
          res as unknown as ResultLike,
          round,
        );
        winner += pts.winner;
        method += pts.method;
        score += pts.score;
        pkScore += pts.pkScore;
        if (pts.score > 0) exactCount++;
        if (pts.method > 0) methodCount++;
      }

      // Final-score tiebreaker (used by the Simple board). The Final score
      // is captured even in Simple mode for the explicit purpose of
      // tiebreaking ties on advancement points.
      const finalRes = resBySlot.get("F");
      const finalPick = pickBySlot.get("F");
      if (
        finalRes?.winner &&
        finalPick &&
        finalPick.winnerGoals != null &&
        finalPick.loserGoals != null &&
        finalRes.winnerGoals != null &&
        finalRes.loserGoals != null
      ) {
        finalTiebreakError =
          Math.abs(finalPick.winnerGoals - finalRes.winnerGoals) +
          Math.abs(finalPick.loserGoals - finalRes.loserGoals);
      }

      rows.push({
        contestantId: contestant._id,
        name: `${contestant.firstName} ${contestant.lastName}`.trim(),
        submitted: contestant.submitted,
        isAdvanced,
        winner,
        method,
        score,
        pkScore,
        simplePoints: winner,
        advancedPoints: winner + method + score + pkScore,
        exactCount,
        methodCount,
        finalTiebreakError,
      });
    }

    const sortSimple = (a: Row, b: Row) => {
      if (b.simplePoints !== a.simplePoints) return b.simplePoints - a.simplePoints;
      const ae = a.finalTiebreakError ?? TIE_INF;
      const be = b.finalTiebreakError ?? TIE_INF;
      return ae - be;
    };
    const sortAdvanced = (a: Row, b: Row) => {
      if (b.advancedPoints !== a.advancedPoints) return b.advancedPoints - a.advancedPoints;
      if (b.exactCount !== a.exactCount) return b.exactCount - a.exactCount;
      if (b.methodCount !== a.methodCount) return b.methodCount - a.methodCount;
      return 0;
    };

    const simple = rows.slice().sort(sortSimple);
    const advanced = rows.filter((r) => r.isAdvanced).sort(sortAdvanced);

    const awards: { champion: string[]; goldenBoot: string[] } = {
      champion: [],
      goldenBoot: [],
    };
    if (simple.length > 0) {
      const top = simple[0].simplePoints;
      const tb = simple[0].finalTiebreakError ?? TIE_INF;
      awards.champion = simple
        .filter(
          (r) =>
            r.simplePoints === top && (r.finalTiebreakError ?? TIE_INF) === tb,
        )
        .map((r) => r.contestantId);
    }
    if (advanced.length > 0) {
      const topPts = advanced[0].advancedPoints;
      const topExact = advanced[0].exactCount;
      const topMethod = advanced[0].methodCount;
      awards.goldenBoot = advanced
        .filter(
          (r) =>
            r.advancedPoints === topPts &&
            r.exactCount === topExact &&
            r.methodCount === topMethod,
        )
        .map((r) => r.contestantId);
    }

    return { simple, advanced, awards };
  },
});
