import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../../convex/schema";
import { internal } from "../../convex/_generated/api";

const modules = import.meta.glob("../../convex/**/*.ts");

// The real R16 seeding as it exists in prod (schedule.ts slot mapping), plus
// the downstream knockout rows the cascade writes into.
async function seedBracket(ctx: any) {
  await ctx.db.insert("settings", {
    key: "main",
    accessCode: "X",
    r32Locked: false,
    r16Locked: false,
  });
  const adminId = await ctx.db.insert("admins", {
    username: "admin",
    displayName: "Admin",
    passwordHash: "pbkdf2$100000$ZZZZ$QQQQ",
  });
  await ctx.db.insert("results", { slot: "R16-1", teamA: "Paraguay", teamB: "France" });
  await ctx.db.insert("results", { slot: "R16-2", teamA: "Canada", teamB: "Morocco" });
  await ctx.db.insert("results", { slot: "R16-3", teamA: "Portugal", teamB: "Spain" });
  await ctx.db.insert("results", { slot: "R16-4", teamA: "USA", teamB: "Belgium" });
  await ctx.db.insert("results", { slot: "R16-5", teamA: "Brazil", teamB: "Norway" });
  await ctx.db.insert("results", { slot: "R16-6", teamA: "Mexico", teamB: "England" });
  await ctx.db.insert("results", { slot: "R16-7", teamA: "Argentina", teamB: "Egypt" });
  await ctx.db.insert("results", { slot: "R16-8", teamA: "Switzerland", teamB: "Colombia" });
  for (const slot of ["QF-1", "QF-2", "QF-3", "QF-4", "SF-1", "SF-2", "F", "BM"]) {
    await ctx.db.insert("results", { slot });
  }
  return { adminId };
}

async function getBySlot(ctx: any, slot: string) {
  return await ctx.db
    .query("results")
    .withIndex("by_slot", (q: any) => q.eq("slot", slot))
    .unique();
}

test("applyR16Results records all eight results and advances winners into the QFs", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await seedBracket(ctx);
  });
  const report = await t.mutation(internal.ops.applyR16Results, {});
  expect(report.map((r: any) => r.status)).toEqual(Array(8).fill("recorded"));
  await t.run(async (ctx) => {
    const r16_8 = await getBySlot(ctx, "R16-8");
    expect(r16_8.winner).toBe("Switzerland");
    expect(r16_8.result).toBe("PK");
    expect(r16_8.pkWinner).toBe(4);
    expect(r16_8.pkLoser).toBe(3);
    const qf1 = await getBySlot(ctx, "QF-1");
    expect([qf1.teamA, qf1.teamB]).toEqual(["France", "Morocco"]);
    const qf2 = await getBySlot(ctx, "QF-2");
    expect([qf2.teamA, qf2.teamB]).toEqual(["Spain", "Belgium"]);
    const qf3 = await getBySlot(ctx, "QF-3");
    expect([qf3.teamA, qf3.teamB]).toEqual(["Norway", "England"]);
    const qf4 = await getBySlot(ctx, "QF-4");
    expect([qf4.teamA, qf4.teamB]).toEqual(["Argentina", "Switzerland"]);
  });
});

test("applyR16Results is idempotent and never overwrites a manually recorded result", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await seedBracket(ctx);
    // Admin already entered R16-1 by hand — with a different score.
    const row = await getBySlot(ctx, "R16-1");
    await ctx.db.patch(row._id, {
      winner: "France",
      result: "AET",
      winnerGoals: 2,
      loserGoals: 1,
    });
  });
  const first = await t.mutation(internal.ops.applyR16Results, {});
  expect(first.find((r: any) => r.slot === "R16-1")?.status).toBe("skipped");
  const second = await t.mutation(internal.ops.applyR16Results, {});
  expect(second.map((r: any) => r.status)).toEqual(Array(8).fill("skipped"));
  await t.run(async (ctx) => {
    const r16_1 = await getBySlot(ctx, "R16-1");
    expect(r16_1.result).toBe("AET"); // manual entry untouched
    expect(r16_1.winnerGoals).toBe(2);
  });
});

test("applyR16Results matches winners case-insensitively and records the seeded spelling", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await seedBracket(ctx);
    const row = await getBySlot(ctx, "R16-1");
    await ctx.db.patch(row._id, { teamA: "paraguay", teamB: "FRANCE" });
  });
  await t.mutation(internal.ops.applyR16Results, {});
  await t.run(async (ctx) => {
    const r16_1 = await getBySlot(ctx, "R16-1");
    expect(r16_1.winner).toBe("FRANCE"); // seeded spelling, not "France"
    const qf1 = await getBySlot(ctx, "QF-1");
    expect(qf1.teamA).toBe("FRANCE");
  });
});

test("applyR16Results skips a slot whose seeded teams don't contain the expected winner", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await seedBracket(ctx);
    const row = await getBySlot(ctx, "R16-3");
    await ctx.db.patch(row._id, { teamA: "Foo", teamB: "Bar" });
  });
  const report = await t.mutation(internal.ops.applyR16Results, {});
  const r3 = report.find((r: any) => r.slot === "R16-3");
  expect(r3?.status).toBe("skipped");
  expect(r3?.note).toMatch(/Spain/);
  await t.run(async (ctx) => {
    const r16_3 = await getBySlot(ctx, "R16-3");
    expect(r16_3.winner).toBeUndefined();
    const qf2 = await getBySlot(ctx, "QF-2");
    expect(qf2.teamA).toBeUndefined(); // nothing advanced into the R16-3 feeder position
    expect(qf2.teamB).toBe("Belgium"); // the healthy feeder still advanced
  });
});

test("applyR16Results throws when no admin is seeded", async () => {
  const t = convexTest(schema, modules);
  await expect(t.mutation(internal.ops.applyR16Results, {})).rejects.toThrow(/no admin/i);
});
