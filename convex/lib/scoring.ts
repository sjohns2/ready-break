// Phase 05 / ADR 0010:
//   R32 → all-zero (tutorial round).
//   Winner correct (universal): +3 per pick.
//   Method correct on Advanced: +2.
//   Exact-score correct on Advanced: +2 (includes PK score when result.result === "PK").
//   PK-score correct on Advanced: +3, gated on score also being correct.

import {
  ADV_METHOD_BONUS,
  ADV_EXACT_SCORE_BONUS,
  ADV_PK_SCORE_BONUS,
} from "./bracket";

export type PickPoints = {
  winner: number;
  method: number;
  score: number;
  pkScore: number;
};

export type PickLike = {
  winner?: string;
  mode?: "simple" | "advanced";
  result?: "FT" | "AET" | "PK";
  winnerGoals?: number;
  loserGoals?: number;
  pkWinner?: number;
  pkLoser?: number;
};

export type ResultLike = {
  winner?: string;
  result?: "FT" | "AET" | "PK";
  winnerGoals?: number;
  loserGoals?: number;
  pkWinner?: number;
  pkLoser?: number;
};

export function exactScoreMatch(pick: PickLike, res: ResultLike): boolean {
  // A bonus needs a real recorded scoreline AND a real predicted one —
  // otherwise undefined === undefined would award exact-score points for
  // unplayed matches (every slot gets a skeleton results row at setup) or
  // for picks whose goal steppers were never touched.
  if (res.winnerGoals == null || res.loserGoals == null) return false;
  if (pick.winnerGoals == null || pick.loserGoals == null) return false;
  if (pick.winnerGoals !== res.winnerGoals) return false;
  if (pick.loserGoals !== res.loserGoals) return false;
  if (res.result === "PK") {
    if (res.pkWinner == null || res.pkLoser == null) return false;
    if (pick.pkWinner == null || pick.pkLoser == null) return false;
    return pick.pkWinner === res.pkWinner && pick.pkLoser === res.pkLoser;
  }
  return true;
}

export function pickPoints(
  pick: PickLike,
  res: ResultLike,
  round: string,
): PickPoints {
  if (round === "R32") return { winner: 0, method: 0, score: 0, pkScore: 0 };

  const winner =
    pick.winner && res.winner && pick.winner === res.winner ? 3 : 0;

  let method = 0;
  let score = 0;
  let pkScore = 0;

  if (pick.mode !== "advanced") {
    return { winner, method, score, pkScore };
  }

  if (pick.result && res.result && pick.result === res.result) {
    method = ADV_METHOD_BONUS; // 2
  }

  if (exactScoreMatch(pick, res)) {
    score = ADV_EXACT_SCORE_BONUS; // 2
    if (res.result === "PK") {
      // PK fields already matched inside exactScoreMatch's PK branch.
      pkScore = ADV_PK_SCORE_BONUS; // 3
    }
  }

  return { winner, method, score, pkScore };
}
