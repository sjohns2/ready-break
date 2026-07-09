import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";

const modules = import.meta.glob("../../convex/**/*.ts");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function seedContestant(ctx: any, firstName: string, lastName: string) {
  return await ctx.db.insert("contestants", {
    firstName,
    lastName,
    pinHash: "pbkdf2$x$",
    submitted: true,
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function seedResult(ctx: any, slot: string, data: Record<string, unknown>) {
  const row = await ctx.db
    .query("results")
    .withIndex("by_slot", (q: any) => q.eq("slot", slot))
    .unique();
  if (row) await ctx.db.patch(row._id, data);
  else await ctx.db.insert("results", { slot, ...data });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function seedPick(ctx: any, contestantId: string, slot: string, data: Record<string, unknown>) {
  await ctx.db.insert("picks", { contestantId, slot, ...data });
}

test("simple board lists every contestant; advanced only includes contestants with ≥1 advanced pick", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const c1 = await seedContestant(ctx, "Alice", "Solo");
    const c2 = await seedContestant(ctx, "Bob", "Mixed");
    const c3 = await seedContestant(ctx, "Cara", "Plain");
    await seedPick(ctx, c1, "R16-1", { winner: "A", mode: "simple" });
    await seedPick(ctx, c1, "QF-1", { winner: "X", mode: "simple" });
    await seedPick(ctx, c2, "R16-1", { winner: "A", mode: "simple" });
    await seedPick(ctx, c2, "QF-1", {
      winner: "X",
      mode: "advanced",
      result: "FT",
      winnerGoals: 1,
      loserGoals: 0,
    });
    await seedPick(ctx, c3, "R16-1", { winner: "A", mode: "simple" });
    await seedResult(ctx, "R16-1", { winner: "A" });
    await seedResult(ctx, "QF-1", { winner: "X" });
  });
  const lb = await t.query(api.leaderboard.leaderboards, {});
  expect(lb.simple.length).toBe(3);
  expect(lb.advanced.length).toBe(1);
  expect(lb.simple[0].name).toBe("Alice Solo");
  expect(lb.simple[0].winner).toBe(6);
});

test("Champion award = top of Simple board; ties share", async () => {
  const t = convexTest(schema, modules);
  let aId = "";
  let bId = "";
  await t.run(async (ctx) => {
    aId = await seedContestant(ctx, "Anna", "One");
    bId = await seedContestant(ctx, "Ben", "Two");
    for (const c of [aId, bId])
      await seedPick(ctx, c, "R16-1", { winner: "A", mode: "simple" });
    await seedResult(ctx, "R16-1", { winner: "A" });
  });
  const lb = await t.query(api.leaderboard.leaderboards, {});
  expect(lb.awards.champion.length).toBe(2);
  expect(lb.awards.champion.sort()).toEqual([aId, bId].sort());
});

test("Golden Boot award = top of Advanced board; Champion still goes to both Anna and Ben", async () => {
  const t = convexTest(schema, modules);
  let aId = "";
  let bId = "";
  await t.run(async (ctx) => {
    aId = await seedContestant(ctx, "Anna", "One");
    bId = await seedContestant(ctx, "Ben", "Two");
    await seedPick(ctx, aId, "R16-1", { winner: "A", mode: "simple" });
    await seedPick(ctx, bId, "R16-1", {
      winner: "A",
      mode: "advanced",
      result: "FT",
      winnerGoals: 1,
      loserGoals: 0,
    });
    await seedResult(ctx, "R16-1", {
      winner: "A",
      result: "FT",
      winnerGoals: 1,
      loserGoals: 0,
    });
  });
  const lb = await t.query(api.leaderboard.leaderboards, {});
  expect(lb.awards.goldenBoot).toEqual([bId]);
  expect(lb.awards.champion.length).toBe(2);
  expect(lb.awards.champion.sort()).toEqual([aId, bId].sort());
});

test("Simple-board tiebreak: closeness of predicted Final score wins the tie", async () => {
  const t = convexTest(schema, modules);
  let annaId = "";
  let benId = "";
  await t.run(async (ctx) => {
    annaId = await seedContestant(ctx, "Anna", "One");
    benId = await seedContestant(ctx, "Ben", "Two");
    await seedPick(ctx, annaId, "R16-1", { winner: "A", mode: "simple" });
    await seedPick(ctx, benId, "R16-1", { winner: "A", mode: "simple" });
    await seedPick(ctx, annaId, "F", {
      winner: "A",
      mode: "simple",
      winnerGoals: 2,
      loserGoals: 1,
    });
    await seedPick(ctx, benId, "F", {
      winner: "A",
      mode: "simple",
      winnerGoals: 3,
      loserGoals: 1,
    });
    await seedResult(ctx, "R16-1", { winner: "A" });
    await seedResult(ctx, "F", { winner: "A", winnerGoals: 2, loserGoals: 1 });
  });
  const lb = await t.query(api.leaderboard.leaderboards, {});
  const anna = lb.simple.find((r: { contestantId: string }) => r.contestantId === annaId);
  const ben = lb.simple.find((r: { contestantId: string }) => r.contestantId === benId);
  expect(anna).toBeDefined();
  expect(ben).toBeDefined();
  expect(anna!.finalTiebreakError).toBe(0);
  expect(ben!.finalTiebreakError).toBe(1);
  expect(lb.awards.champion).toEqual([annaId]);
});
