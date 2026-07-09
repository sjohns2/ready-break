import { test, expect } from "vitest";
import { pickPoints } from "../../convex/lib/scoring";

const R16 = "R16";
const QF = "QF";

test("R32 returns all zeros regardless of pick / result", () => {
  expect(
    pickPoints(
      {
        winner: "X",
        mode: "advanced",
        result: "FT",
        winnerGoals: 2,
        loserGoals: 1,
        pkWinner: 5,
        pkLoser: 4,
      },
      {
        winner: "X",
        result: "FT",
        winnerGoals: 2,
        loserGoals: 1,
        pkWinner: 5,
        pkLoser: 4,
      },
      "R32",
    ),
  ).toEqual({ winner: 0, method: 0, score: 0, pkScore: 0 });
});

test("winner-correct awards +3 for a simple pick", () => {
  expect(
    pickPoints({ winner: "X", mode: "simple" }, { winner: "X" }, R16),
  ).toEqual({ winner: 3, method: 0, score: 0, pkScore: 0 });
});

test("winner-correct awards 0 for wrong winner", () => {
  expect(
    pickPoints({ winner: "X", mode: "simple" }, { winner: "Y" }, R16),
  ).toEqual({ winner: 0, method: 0, score: 0, pkScore: 0 });
});

test("method correct on Advanced awards +2", () => {
  expect(
    pickPoints(
      { winner: "X", mode: "advanced", result: "FT" },
      { winner: "X", result: "FT" },
      R16,
    ).method,
  ).toBe(2);
});

test("method wrong on Advanced awards 0", () => {
  expect(
    pickPoints(
      { winner: "X", mode: "advanced", result: "FT" },
      { winner: "X", result: "AET" },
      R16,
    ).method,
  ).toBe(0);
});

test("simple-mode picks never earn method/score/PK bonuses", () => {
  expect(
    pickPoints(
      {
        winner: "X",
        mode: "simple",
        result: "FT",
        winnerGoals: 2,
        loserGoals: 1,
      },
      { winner: "X", result: "FT", winnerGoals: 2, loserGoals: 1 },
      R16,
    ),
  ).toEqual({ winner: 3, method: 0, score: 0, pkScore: 0 });
});

test("FT scoreline correct on Advanced earns score bonus (no PK-score since not a PK)", () => {
  expect(
    pickPoints(
      {
        winner: "X",
        mode: "advanced",
        result: "FT",
        winnerGoals: 2,
        loserGoals: 1,
      },
      { winner: "X", result: "FT", winnerGoals: 2, loserGoals: 1 },
      R16,
    ),
  ).toEqual({ winner: 3, method: 2, score: 2, pkScore: 0 });
});

test("PK match (full correct) earns method + score + PK-score (3+2+2+3=10)", () => {
  expect(
    pickPoints(
      {
        winner: "X",
        mode: "advanced",
        result: "PK",
        winnerGoals: 1,
        loserGoals: 1,
        pkWinner: 5,
        pkLoser: 4,
      },
      {
        winner: "X",
        result: "PK",
        winnerGoals: 1,
        loserGoals: 1,
        pkWinner: 5,
        pkLoser: 4,
      },
      QF,
    ),
  ).toEqual({ winner: 3, method: 2, score: 2, pkScore: 3 });
});

test("PK with FT score wrong (2-2 vs 1-1) earns no PK-score (gated by score)", () => {
  expect(
    pickPoints(
      {
        winner: "X",
        mode: "advanced",
        result: "PK",
        winnerGoals: 2,
        loserGoals: 2,
        pkWinner: 5,
        pkLoser: 4,
      },
      {
        winner: "X",
        result: "PK",
        winnerGoals: 1,
        loserGoals: 1,
        pkWinner: 5,
        pkLoser: 4,
      },
      QF,
    ),
  ).toEqual({ winner: 3, method: 2, score: 0, pkScore: 0 });
});

test("PK with FT score right but PK-score wrong earns 0 for score too (PK mismatch in exactScoreMatch)", () => {
  expect(
    pickPoints(
      {
        winner: "X",
        mode: "advanced",
        result: "PK",
        winnerGoals: 1,
        loserGoals: 1,
        pkWinner: 6,
        pkLoser: 5,
      },
      {
        winner: "X",
        result: "PK",
        winnerGoals: 1,
        loserGoals: 1,
        pkWinner: 5,
        pkLoser: 4,
      },
      QF,
    ),
  ).toEqual({ winner: 3, method: 2, score: 0, pkScore: 0 });
});
