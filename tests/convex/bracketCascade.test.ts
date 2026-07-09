import { test, expect } from "vitest";
import {
  candidates,
  predictedLoser,
  cascade,
} from "../../convex/lib/bracketCascade";

test("predictedLoser returns the other feeder winner when SF winner matches one", () => {
  expect(
    predictedLoser("SF-1", {
      "QF-1": { winner: "A" },
      "QF-2": { winner: "B" },
      "SF-1": { winner: "A" },
    }),
  ).toBe("B");
  expect(
    predictedLoser("SF-1", {
      "QF-1": { winner: "A" },
      "QF-2": { winner: "B" },
      "SF-1": { winner: "B" },
    }),
  ).toBe("A");
});

test("predictedLoser is undefined when feeders or SF winner missing", () => {
  expect(predictedLoser("SF-1", { "SF-1": { winner: "A" } })).toBeUndefined();
  expect(
    predictedLoser("SF-1", {
      "QF-1": { winner: "A" },
      "SF-1": { winner: "A" },
    }),
  ).toBeUndefined();
});

test("predictedLoser is undefined when SF winner doesn't match either feeder (orphan pick)", () => {
  expect(
    predictedLoser("SF-1", {
      "QF-1": { winner: "A" },
      "QF-2": { winner: "B" },
      "SF-1": { winner: "Z" },
    }),
  ).toBeUndefined();
});

test("candidates('BM') returns the predicted SF losers (other of each SF's feeders)", () => {
  // SF-1 winner = A; other of QF-1/QF-2 = B.
  // SF-2 winner = Z; other of QF-3/QF-4 = W.
  // So BM candidates are [B, W].
  expect(
    candidates("BM", {
      "QF-1": { winner: "A" },
      "QF-2": { winner: "B" },
      "QF-3": { winner: "W" },
      "QF-4": { winner: "Z" },
      "SF-1": { winner: "A" },
      "SF-2": { winner: "Z" },
      BM: { winner: "B" },
    }),
  ).toEqual(["B", "W"]);
});

test("cascade clears BM when its winner is not in fully-defined SF losers", () => {
  // All SFs picked; SF-1 loser = B, SF-2 loser = W. BM = X (not in [B, W]) → invalid.
  const before = {
    "QF-1": { winner: "A" },
    "QF-2": { winner: "B" },
    "QF-3": { winner: "W" },
    "QF-4": { winner: "Z" },
    "SF-1": { winner: "A" },
    "SF-2": { winner: "Z" },
    F: { winner: "A" },
    BM: { winner: "X" },
  };
  expect(cascade(before)["BM"]).toBeUndefined();
});

test("cascade keeps BM valid when its winner matches a defined SF loser", () => {
  // BM = B (SF-1 loser). All feeders well-defined → stays.
  const picks = {
    "QF-1": { winner: "A" },
    "QF-2": { winner: "B" },
    "QF-3": { winner: "W" },
    "QF-4": { winner: "Z" },
    "SF-1": { winner: "A" },
    "SF-2": { winner: "Z" },
    F: { winner: "A" },
    BM: { winner: "B" },
  };
  expect(cascade(picks)["BM"]).toEqual({ winner: "B" });
});

test("cascade is conservative: a pick survives when any feeder is undefined", () => {
  // QF-1 = A picked early before R16-2; cascade should NOT clear it.
  const picks = {
    "R16-1": { winner: "X" },
    "QF-1": { winner: "A" },
  };
  expect(cascade(picks)["QF-1"]).toEqual({ winner: "A" });
});

test("cascade invalidates F when SF winner no longer matches its feeders (both well-defined)", () => {
  const out = cascade({
    "QF-1": { winner: "A" },
    "QF-2": { winner: "B" },
    "QF-3": { winner: "W" },
    "QF-4": { winner: "Z" },
    "SF-1": { winner: "A" },
    "SF-2": { winner: "W" },
    F: { winner: "B" }, // B isn't in (A, W) → must clear
  });
  expect(out["F"]).toBeUndefined();
});

test("cascade keeps a pick of the real advanced team even when the player's feeder pick was wrong", () => {
  // Player predicted Norway (right) and Mexico (wrong) in R16; results advanced
  // Norway and England into QF-3. Picking England — offered on the card as the
  // real team — must survive the cascade.
  const out = cascade(
    {
      "R16-5": { winner: "Norway" },
      "R16-6": { winner: "Mexico" },
      "QF-3": { winner: "England" },
    },
    { "QF-3": { teamA: "Norway", teamB: "England" } },
  );
  expect(out["QF-3"]).toEqual({ winner: "England" });
});

test("cascade still clears a pick that matches neither real nor predicted candidates", () => {
  const out = cascade(
    {
      "R16-5": { winner: "Norway" },
      "R16-6": { winner: "Mexico" },
      "QF-3": { winner: "Brazil" },
    },
    { "QF-3": { teamA: "Norway", teamB: "England" } },
  );
  expect(out["QF-3"]).toBeUndefined();
});

test("candidates prefers real teams position-by-position over predictions", () => {
  expect(
    candidates(
      "QF-3",
      { "R16-5": { winner: "Norway" }, "R16-6": { winner: "Mexico" } },
      { "QF-3": { teamA: "Norway", teamB: "England" } },
    ),
  ).toEqual(["Norway", "England"]);
});

test("cascade leaves R32 / R16 picks alone (leaf-level)", () => {
  const picks = {
    "R32-1": { winner: "X" },
    "R16-1": { winner: "Y" },
    "R16-2": { winner: "Z" },
  };
  expect(cascade(picks)).toEqual(picks);
});
