// Pure transforms — no Convex runtime. Phase 02+ uses these from
// `access.migrate`, but Phase 01 ships them with full unit coverage.

type Mode = "simple" | "advanced";
type Result = "FT" | "AET" | "PK";

export function migrateContestant(
  legacy: {
    firstName: string;
    lastName: string;
    submitted: boolean;
    bracketType?: string;
    pinHash?: string;
  },
  sentinelPinHash: string,
) {
  const { bracketType: _omit, ...rest } = legacy;
  return { ...rest, pinHash: legacy.pinHash ?? sentinelPinHash };
}

export function migratePick(legacy: {
  slot: string;
  winner: string;
  method?: string;
  mode?: string;
  result?: string;
  winnerGoals?: number;
  loserGoals?: number;
  pkWinner?: number;
  pkLoser?: number;
}): {
  slot: string;
  winner: string;
  mode: Mode;
  result?: Result;
  winnerGoals?: number;
  loserGoals?: number;
  pkWinner?: number;
  pkLoser?: number;
} {
  const { method, mode, result, ...rest } = legacy;
  const nextMode: Mode = mode === "advanced" ? "advanced" : "simple";
  const nextResult: Result | undefined =
    result === "FT" || result === "AET" || result === "PK"
      ? result
      : method === "FT" || method === "PK"
        ? method
        : undefined;
  return { ...rest, mode: nextMode, result: nextResult };
}

export function migrateResult(legacy: {
  slot: string;
  teamA?: string;
  teamB?: string;
  winner?: string;
  method?: string;
  result?: string;
  winnerGoals?: number;
  loserGoals?: number;
  pkWinner?: number;
  pkLoser?: number;
}): {
  slot: string;
  teamA?: string;
  teamB?: string;
  winner?: string;
  result?: Result;
  winnerGoals?: number;
  loserGoals?: number;
  pkWinner?: number;
  pkLoser?: number;
} {
  const { method, result, ...rest } = legacy;
  const nextResult: Result | undefined =
    result === "FT" || result === "AET" || result === "PK"
      ? result
      : method === "FT" || method === "PK"
        ? method
        : undefined;
  return { ...rest, result: nextResult };
}
