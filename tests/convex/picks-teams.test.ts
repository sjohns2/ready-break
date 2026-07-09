import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";

const modules = import.meta.glob("../../convex/**/*.ts");

// getR32AndR16Teams (widened): returns teamA/teamB for EVERY slot, so the
// bracket UI can show real matchups for QF/SF/F once results advance winners
// into them — not just the admin-seeded R32/R16 rows and BM.
test("getR32AndR16Teams returns downstream knockout slots, including partial ones", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await ctx.db.insert("results", { slot: "R16-1", teamA: "Paraguay", teamB: "France" });
    await ctx.db.insert("results", { slot: "QF-1", teamA: "France", teamB: "Morocco" });
    await ctx.db.insert("results", { slot: "QF-2", teamA: "Spain" }); // one feeder still unplayed
    await ctx.db.insert("results", { slot: "SF-1" });
  });
  const map = await t.query(api.picks.getR32AndR16Teams, {});
  expect(map["R16-1"]).toEqual({ teamA: "Paraguay", teamB: "France" });
  expect(map["QF-1"]).toEqual({ teamA: "France", teamB: "Morocco" });
  expect(map["QF-2"]).toEqual({ teamA: "Spain", teamB: undefined });
  expect(map["SF-1"]).toEqual({ teamA: undefined, teamB: undefined });
});
