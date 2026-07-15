// Regression tests for the 2026-07 hardening pass:
//   * savePicks rejects duplicate slots and insane score numbers
//   * exactScoreMatch requires real scorelines on both sides
//   * leaderboard ignores skeleton results rows (no recorded winner)
//   * access.setup can no longer overwrite a live access code
//   * migrate's legacy sentinel PIN is not derivable from the player's name
import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";
import { exactScoreMatch } from "../../convex/lib/scoring";

const modules = import.meta.glob("../../convex/**/*.ts");

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

// Jun 1, 2026 — before every kickoff, so no slot is locked.
const BEFORE_ALL_KICKOFFS = Date.UTC(2026, 5, 1);

async function seedContestant(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "X",
      r32Locked: false,
      r16Locked: false,
    });
    const { hashPin } = await import("../../convex/lib/crypto");
    return await ctx.db.insert("contestants", {
      firstName: "Hard",
      lastName: "Ening",
      pinHash: await hashPin("1111"),
      submitted: false,
    });
  });
}

/* ── savePicks payload validation ──────────────────────────────────────── */

test("savePicks rejects two picks for the same slot in one submission", async () => {
  vi.setSystemTime(BEFORE_ALL_KICKOFFS);
  const t = convexTest(schema, modules);
  const contestantId = await seedContestant(t);
  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [
        { slot: "F", winner: "France", mode: "simple" as const },
        { slot: "F", winner: "Brazil", mode: "simple" as const },
      ],
      submit: false,
    }),
  ).rejects.toThrow("Duplicate pick for F");
  const saved = await t.run(async (ctx) => ctx.db.query("picks").collect());
  expect(saved).toHaveLength(0);
});

test.each([
  ["NaN", Number.NaN],
  ["Infinity", Number.POSITIVE_INFINITY],
  ["negative", -1],
  ["fractional", 1.5],
  ["absurdly large", 100],
])("savePicks rejects %s goal values", async (_label, bad) => {
  vi.setSystemTime(BEFORE_ALL_KICKOFFS);
  const t = convexTest(schema, modules);
  const contestantId = await seedContestant(t);
  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [
        {
          slot: "F",
          winner: "France",
          mode: "advanced" as const,
          result: "FT" as const,
          winnerGoals: bad,
          loserGoals: 1,
        },
      ],
      submit: false,
    }),
  ).rejects.toThrow("winnerGoals must be a whole number");
  const saved = await t.run(async (ctx) => ctx.db.query("picks").collect());
  expect(saved).toHaveLength(0);
});

test("savePicks still accepts a normal scoreline", async () => {
  vi.setSystemTime(BEFORE_ALL_KICKOFFS);
  const t = convexTest(schema, modules);
  const contestantId = await seedContestant(t);
  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [
        {
          slot: "F",
          winner: "France",
          mode: "advanced" as const,
          result: "FT" as const,
          winnerGoals: 2,
          loserGoals: 0,
        },
      ],
      submit: false,
    }),
  ).resolves.toBe("ok");
});

/* ── exactScoreMatch missing-data guards ───────────────────────────────── */

test("exactScoreMatch is false when neither side has a scoreline", () => {
  expect(exactScoreMatch({}, {})).toBe(false);
});

test("exactScoreMatch is false when the pick has no scoreline", () => {
  expect(exactScoreMatch({}, { winnerGoals: 2, loserGoals: 1 })).toBe(false);
});

test("exactScoreMatch is false when the result has no scoreline", () => {
  expect(exactScoreMatch({ winnerGoals: 2, loserGoals: 1 }, {})).toBe(false);
});

test("exactScoreMatch is false for a PK result missing shootout numbers on both sides", () => {
  expect(
    exactScoreMatch(
      { winnerGoals: 1, loserGoals: 1, result: "PK" },
      { winnerGoals: 1, loserGoals: 1, result: "PK" },
    ),
  ).toBe(false);
});

test("exactScoreMatch still matches complete identical scorelines", () => {
  expect(
    exactScoreMatch({ winnerGoals: 2, loserGoals: 1 }, { winnerGoals: 2, loserGoals: 1 }),
  ).toBe(true);
  expect(
    exactScoreMatch(
      { winnerGoals: 1, loserGoals: 1, pkWinner: 4, pkLoser: 3 },
      { winnerGoals: 1, loserGoals: 1, pkWinner: 4, pkLoser: 3, result: "PK" },
    ),
  ).toBe(true);
});

/* ── leaderboard skeleton-row guard ────────────────────────────────────── */

test("an advanced pick with no goals earns nothing from an unplayed match's skeleton row", async () => {
  const t = convexTest(schema, modules);
  const contestantId = await seedContestant(t);
  await t.run(async (ctx) => {
    // The skeleton results row access.setup creates for every slot: no winner,
    // no scores. Before the fix this row awarded the +2 exact-score bonus.
    await ctx.db.insert("results", { slot: "QF-1" });
    await ctx.db.insert("picks", {
      contestantId,
      slot: "QF-1",
      winner: "France",
      mode: "advanced" as const,
      result: "FT" as const,
      // goal steppers never touched — winnerGoals/loserGoals undefined
    });
  });
  const { advanced } = await t.query(api.leaderboard.leaderboards, {});
  expect(advanced).toHaveLength(1);
  expect(advanced[0].advancedPoints).toBe(0);
  expect(advanced[0].exactCount).toBe(0);
});

/* ── access.setup can't touch a live contest ───────────────────────────── */

test("setup bootstraps once, then rejects instead of overwriting the access code", async () => {
  const t = convexTest(schema, modules);
  await expect(t.mutation(api.access.setup, { accessCode: "REAL" })).resolves.toBe("ok");
  await expect(t.mutation(api.access.setup, { accessCode: "HIJACKED" })).rejects.toThrow(
    "Already set up",
  );
  const settings = await t.run(async (ctx) =>
    ctx.db.query("settings").withIndex("by_key", (q) => q.eq("key", "main")).unique(),
  );
  expect(settings?.accessCode).toBe("REAL");
});

/* ── migrate sentinel is not derivable from the public name ────────────── */

test("a migrated legacy contestant cannot be recovered with the name-derived sentinel string", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "X",
      r32Locked: false,
      r16Locked: false,
    });
    // Legacy row predating the PIN feature ("" is falsy, so migrate treats it
    // as missing and fills in a sentinel).
    await ctx.db.insert("contestants", {
      firstName: "John",
      lastName: "Smith",
      pinHash: "",
      submitted: false,
    });
  });
  await t.mutation(api.access.migrate, {});
  // The old sentinel was hashPin(`__legacy__::${firstName}::${lastName}`) —
  // derivable by anyone reading the public source. It must not verify.
  await expect(
    t.mutation(api.access.recover, {
      firstName: "John",
      lastName: "Smith",
      pin: "__legacy__::John::Smith",
    }),
  ).rejects.toThrow("Wrong PIN.");
});
