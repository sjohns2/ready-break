import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";

const modules = import.meta.glob("../../convex/**/*.ts");

// Mirrors admin-result-bm.test.ts: settings + one admin + the knockout rows
// the SF loserFeed path needs.
async function seedAdminAndSettings(ctx: any) {
  await ctx.db.insert("settings", {
    key: "main",
    accessCode: "X",
    r32Locked: false,
    r16Locked: false,
    r32LockAt: undefined,
    r16LockAt: undefined,
  });
  const adminId = await ctx.db.insert("admins", {
    username: "admin",
    displayName: "Admin",
    passwordHash: "pbkdf2$100000$ZZZZ$QQQQ",
  });
  await ctx.db.insert("results", { slot: "QF-1", teamA: "ARG", teamB: "BRA" });
  await ctx.db.insert("results", { slot: "QF-2", teamA: "FRA", teamB: "ENG" });
  await ctx.db.insert("results", { slot: "QF-3", teamA: "POR", teamB: "ITA" });
  await ctx.db.insert("results", { slot: "QF-4", teamA: "GER", teamB: "NED" });
  await ctx.db.insert("results", { slot: "SF-1", teamA: "ARG", teamB: "FRA" });
  await ctx.db.insert("results", { slot: "SF-2", teamA: "POR", teamB: "GER" });
  await ctx.db.insert("results", { slot: "F" });
  await ctx.db.insert("results", { slot: "BM" });
  return { adminId };
}

async function getBySlot(ctx: any, slot: string) {
  return await ctx.db
    .query("results")
    .withIndex("by_slot", (q: any) => q.eq("slot", slot))
    .unique();
}

test("clearResult wipes the recorded result and un-advances winner + loser", async () => {
  const t = convexTest(schema, modules);
  let sf1: any, fRow: any, bm: any;
  await t.run(async (ctx) => {
    const { adminId } = await seedAdminAndSettings(ctx);
    // Record the fake SF-1 result: ARG beat FRA 2-1 → F.teamA=ARG, BM.teamA=FRA.
    await t.mutation(api.admin.setResult, {
      adminId: adminId as any,
      slot: "SF-1",
      winner: "ARG",
      result: "FT",
      winnerGoals: 2,
      loserGoals: 1,
    });
    await t.mutation(api.admin.clearResult, {
      adminId: adminId as any,
      slot: "SF-1",
    });
    sf1 = await getBySlot(ctx, "SF-1");
    fRow = await getBySlot(ctx, "F");
    bm = await getBySlot(ctx, "BM");
  });
  expect(sf1.winner).toBeUndefined();
  expect(sf1.result).toBeUndefined();
  expect(sf1.winnerGoals).toBeUndefined();
  expect(sf1.loserGoals).toBeUndefined();
  // Teams stay by default — only the result is cleared.
  expect(sf1.teamA).toBe("ARG");
  expect(sf1.teamB).toBe("FRA");
  // Downstream advancement is undone.
  expect(fRow.teamA).toBeUndefined();
  expect(bm.teamA).toBeUndefined();
});

test("clearResult with clearTeams also blanks the slot's own teams", async () => {
  const t = convexTest(schema, modules);
  let sf1: any;
  await t.run(async (ctx) => {
    const { adminId } = await seedAdminAndSettings(ctx);
    await t.mutation(api.admin.setResult, {
      adminId: adminId as any,
      slot: "SF-1",
      winner: "ARG",
      result: "PK",
      winnerGoals: 1,
      loserGoals: 1,
      pkWinner: 4,
      pkLoser: 2,
    });
    await t.mutation(api.admin.clearResult, {
      adminId: adminId as any,
      slot: "SF-1",
      clearTeams: true,
    });
    sf1 = await getBySlot(ctx, "SF-1");
  });
  expect(sf1.winner).toBeUndefined();
  expect(sf1.pkWinner).toBeUndefined();
  expect(sf1.pkLoser).toBeUndefined();
  expect(sf1.teamA).toBeUndefined();
  expect(sf1.teamB).toBeUndefined();
});

test("clearResult on a slot with no recorded result leaves downstream teams alone", async () => {
  const t = convexTest(schema, modules);
  let fRow: any, bm: any;
  await t.run(async (ctx) => {
    const { adminId } = await seedAdminAndSettings(ctx);
    // SF-2 result feeds F.teamB and BM.teamB; SF-1 stays unrecorded.
    await t.mutation(api.admin.setResult, {
      adminId: adminId as any,
      slot: "SF-2",
      winner: "POR",
      result: "FT",
      winnerGoals: 3,
      loserGoals: 0,
    });
    await t.mutation(api.admin.clearResult, {
      adminId: adminId as any,
      slot: "SF-1",
    });
    fRow = await getBySlot(ctx, "F");
    bm = await getBySlot(ctx, "BM");
  });
  // SF-2's advancement (the other feeder position) must survive.
  expect(fRow.teamB).toBe("POR");
  expect(bm.teamB).toBe("GER");
  expect(fRow.teamA).toBeUndefined();
  expect(bm.teamA).toBeUndefined();
});

// Pins the escape hatch the MatchEditor's "Clear teams" button relies on:
// seeded teams with NO recorded result can still be blanked back to TBD.
test("clearResult with clearTeams blanks teams even when no result was recorded", async () => {
  const t = convexTest(schema, modules);
  let sf1: any, fRow: any;
  await t.run(async (ctx) => {
    const { adminId } = await seedAdminAndSettings(ctx);
    await t.mutation(api.admin.clearResult, {
      adminId: adminId as any,
      slot: "SF-1",
      clearTeams: true,
    });
    sf1 = await getBySlot(ctx, "SF-1");
    fRow = await getBySlot(ctx, "F");
  });
  expect(sf1.teamA).toBeUndefined();
  expect(sf1.teamB).toBeUndefined();
  expect(fRow.teamA).toBeUndefined(); // untouched (was already empty)
});

test("clearResult rejects an unknown slot", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const { adminId } = await seedAdminAndSettings(ctx);
    await expect(
      t.mutation(api.admin.clearResult, {
        adminId: adminId as any,
        slot: "NOPE-1",
      }),
    ).rejects.toThrow(/unknown slot/i);
  });
});
