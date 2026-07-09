import { describe, expect, it } from "vitest";
import { revealScore, trailingExactStreak } from "../../lib/reveal";

const RES = {
  winner: "Argentina",
  result: "FT" as const,
  winnerGoals: 2,
  loserGoals: 1,
};

describe("revealScore (tutorial would-have scoring)", () => {
  it("scores a perfect advanced call: 3+2+2 = 7, exact", () => {
    const s = revealScore(
      {
        winner: "Argentina",
        mode: "advanced",
        result: "FT",
        winnerGoals: 2,
        loserGoals: 1,
      },
      RES,
    );
    expect(s.total).toBe(7);
    expect(s.isExact).toBe(true);
    expect(s.lines.map((l) => l.pts)).toEqual([3, 2, 2]);
  });

  it("scores a perfect PK call: 3+2+2+3 = 10, exact", () => {
    const res = {
      winner: "Argentina",
      result: "PK" as const,
      winnerGoals: 1,
      loserGoals: 1,
      pkWinner: 4,
      pkLoser: 3,
    };
    const s = revealScore(
      {
        winner: "Argentina",
        mode: "advanced",
        result: "PK",
        winnerGoals: 1,
        loserGoals: 1,
        pkWinner: 4,
        pkLoser: 3,
      },
      res,
    );
    expect(s.total).toBe(10);
    expect(s.isExact).toBe(true);
  });

  it("a correct simple pick is worth 3 and counts as exact", () => {
    const s = revealScore({ winner: "Argentina", mode: "simple" }, RES);
    expect(s.total).toBe(3);
    expect(s.isExact).toBe(true);
    expect(s.lines).toEqual([{ label: "Correct winner", pts: 3 }]);
  });

  it("a wrong winner earns nothing", () => {
    const s = revealScore({ winner: "Netherlands", mode: "simple" }, RES);
    expect(s.total).toBe(0);
    expect(s.isExact).toBe(false);
    expect(s.lines).toEqual([]);
  });

  it("partial advanced credit is not exact (winner right, score wrong)", () => {
    const s = revealScore(
      {
        winner: "Argentina",
        mode: "advanced",
        result: "FT",
        winnerGoals: 3,
        loserGoals: 0,
      },
      RES,
    );
    expect(s.total).toBe(5); // winner +3, result type +2
    expect(s.isExact).toBe(false);
  });

  it("PK result needs the shootout score too for an exact call", () => {
    const res = {
      winner: "Argentina",
      result: "PK" as const,
      winnerGoals: 1,
      loserGoals: 1,
      pkWinner: 4,
      pkLoser: 3,
    };
    const s = revealScore(
      {
        winner: "Argentina",
        mode: "advanced",
        result: "PK",
        winnerGoals: 1,
        loserGoals: 1,
        pkWinner: 5,
        pkLoser: 4,
      },
      res,
    );
    // Winner +3, result type +2; exact-score fails because PK numbers differ.
    expect(s.total).toBe(5);
    expect(s.isExact).toBe(false);
  });
});

describe("trailingExactStreak", () => {
  const win = { pick: { winner: "Argentina", mode: "simple" as const }, res: RES };
  const loss = { pick: { winner: "Netherlands", mode: "simple" as const }, res: RES };

  it("counts consecutive perfect picks from the end", () => {
    expect(trailingExactStreak([loss, win, win, win])).toBe(3);
  });

  it("resets when the most recent pick missed", () => {
    expect(trailingExactStreak([win, win, loss])).toBe(0);
  });

  it("is 0 with no finished matches", () => {
    expect(trailingExactStreak([])).toBe(0);
  });
});
