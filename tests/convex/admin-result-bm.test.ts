import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";

const modules = import.meta.glob("../../convex/**/*.ts");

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
  // Seed result rows for QFs + SFs + F + BM with teamA/teamB populated so the
  // loserFeed path can resolve them.
  await ctx.db.insert("results", { slot: "QF-1", teamA: "ARG", teamB: "BRA" });
  await ctx.db.insert("results", { slot: "QF-2", teamA: "FRA", teamB: "ENG" });
  await ctx.db.insert("results", { slot: "QF-3", teamA: "POR", teamB: "ITA" });
  await ctx.db.insert("results", { slot: "QF-4", teamA: "GER", teamB: "NED" });
  await ctx.db.insert("results", { slot: "SF-1", teamA: "ARG", teamB: "FRA" });
  await ctx.db.insert("results", { slot: "SF-2", teamA: "POR", teamB: "GER" });
  await ctx.db.insert("results", { slot: "F", teamA: "", teamB: "" });
  await ctx.db.insert("results", { slot: "BM", teamA: "", teamB: "" });
  return { adminId };
}

test("setResult on SF-1 sets BM.teamA from the SF-1 loser", async () => {
  const t = convexTest(schema, modules);
  let bm: any;
  await t.run(async (ctx) => {
    const { adminId } = await seedAdminAndSettings(ctx);
    await t.mutation(api.admin.setResult, {
      adminId: adminId as any,
      slot: "SF-1",
      winner: "ARG",
      result: "FT",
      winnerGoals: 2,
      loserGoals: 1,
    });
    bm = await ctx.db
      .query("results")
      .withIndex("by_slot", (q: any) => q.eq("slot", "BM"))
      .unique();
  });
  expect(bm).toBeTruthy();
  expect(bm!.teamA).toBe("FRA"); // FRA was the SF-1 loser (teamB when winner=ARG).
});

test("setResult on SF-2 sets BM.teamB from the SF-2 loser", async () => {
  const t = convexTest(schema, modules);
  let bm: any;
  await t.run(async (ctx) => {
    const { adminId } = await seedAdminAndSettings(ctx);
    await t.mutation(api.admin.setResult, {
      adminId: adminId as any,
      slot: "SF-2",
      winner: "POR",
      result: "FT",
      winnerGoals: 3,
      loserGoals: 0,
    });
    bm = await ctx.db
      .query("results")
      .withIndex("by_slot", (q: any) => q.eq("slot", "BM"))
      .unique();
  });
  expect(bm).toBeTruthy();
  expect(bm!.teamB).toBe("GER"); // GER was the SF-2 loser.
});

test("setResult on a non-SF slot does NOT mutate BM", async () => {
  const t = convexTest(schema, modules);
  let bmAfter: any;
  await t.run(async (ctx) => {
    const { adminId } = await seedAdminAndSettings(ctx);
    await t.mutation(api.admin.setResult, {
      adminId: adminId as any,
      slot: "QF-1",
      winner: "ARG",
      result: "FT",
      winnerGoals: 1,
      loserGoals: 0,
    });
    bmAfter = await ctx.db
      .query("results")
      .withIndex("by_slot", (q: any) => q.eq("slot", "BM"))
      .unique();
  });
  expect(bmAfter!.teamA).toBe("");
  expect(bmAfter!.teamB).toBe("");
});

test("setResult on SF-1 also feeds winner into F.teamA (existing behaviour preserved)", async () => {
  const t = convexTest(schema, modules);
  let fRow: any;
  await t.run(async (ctx) => {
    const { adminId } = await seedAdminAndSettings(ctx);
    await t.mutation(api.admin.setResult, {
      adminId: adminId as any,
      slot: "SF-1",
      winner: "ARG",
      result: "FT",
      winnerGoals: 2,
      loserGoals: 1,
    });
    fRow = await ctx.db
      .query("results")
      .withIndex("by_slot", (q: any) => q.eq("slot", "F"))
      .unique();
  });
  expect(fRow!.teamA).toBe("ARG");
});
