import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";

const modules = import.meta.glob("../../convex/**/*.ts");

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

async function seed(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "X",
      r32Locked: false,
      r16Locked: false,
    });
    const { hashPin } = await import("../../convex/lib/crypto");
    return await ctx.db.insert("contestants", {
      firstName: "Lock",
      lastName: "Tester",
      pinHash: await hashPin("1111"),
      submitted: false,
    });
  });
}

const pick = (slot: string) => ({ slot, winner: "AAA", mode: "simple" as const });

// Seeds settings + a contestant that already has one stored pick on `slot`
// (inserted directly, bypassing savePicks, to simulate a pick made before
// kickoff). Returns the contestantId.
async function seedWithStoredPick(
  t: ReturnType<typeof convexTest>,
  slot: string,
  winner: string,
) {
  return await t.run(async (ctx) => {
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "X",
      r32Locked: false,
      r16Locked: false,
    });
    const { hashPin } = await import("../../convex/lib/crypto");
    const contestantId = await ctx.db.insert("contestants", {
      firstName: "Lock",
      lastName: "Tester",
      pinHash: await hashPin("1111"),
      submitted: false,
    });
    await ctx.db.insert("picks", {
      contestantId,
      slot,
      winner,
      mode: "simple" as const,
    });
    return contestantId;
  });
}

// Jul 8, 2026: after all R16 kickoffs (last is R16-8, Jul 7 20:00), before
// QF-1 (Jul 9 20:00). R16 slots are locked; QF+ slots are open.
const AFTER_R16_BEFORE_QF = Date.UTC(2026, 6, 8);

test("a pick for a not-yet-kicked-off match saves", async () => {
  vi.setSystemTime(Date.UTC(2026, 6, 5, 12)); // Jul 5 noon: R16-7 kicks off Jul 7 16:00
  const t = convexTest(schema, modules);
  const contestantId = await seed(t);
  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [pick("R16-7")],
      submit: false,
    }),
  ).resolves.toBe("ok");
});

test("a pick for a kicked-off match rejects with the slot-named error", async () => {
  vi.setSystemTime(Date.UTC(2026, 6, 5, 12)); // R16-2 kicked off Jul 4 17:00
  const t = convexTest(schema, modules);
  const contestantId = await seed(t);
  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [pick("R16-2")],
      submit: false,
    }),
  ).rejects.toThrow("R16-2 is locked — kickoff has passed.");
});

test("one locked pick rejects the whole submission (all-or-nothing preserved)", async () => {
  vi.setSystemTime(Date.UTC(2026, 6, 5, 12));
  const t = convexTest(schema, modules);
  const contestantId = await seed(t);
  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [pick("QF-1"), pick("R16-1")], // R16-1 kicked off Jul 4 21:00
      submit: false,
    }),
  ).rejects.toThrow("R16-1 is locked — kickoff has passed.");
  const saved = await t.run(async (ctx) => ctx.db.query("picks").collect());
  expect(saved).toHaveLength(0);
});

test("legacy r16LockAt in the past does NOT lock future matches", async () => {
  vi.setSystemTime(Date.UTC(2026, 6, 5, 12));
  const t = convexTest(schema, modules);
  const contestantId = await t.run(async (ctx) => {
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "X",
      r16LockAt: Date.UTC(2026, 6, 4, 17), // the old round lock, already passed
    });
    const { hashPin } = await import("../../convex/lib/crypto");
    return await ctx.db.insert("contestants", {
      firstName: "Legacy",
      lastName: "Ignored",
      pinHash: await hashPin("1111"),
      submitted: false,
    });
  });
  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [pick("F")],
      submit: false,
    }),
  ).resolves.toBe("ok");
});

test("manual r16Locked force-locks everything; R32 follows r32Locked only", async () => {
  vi.setSystemTime(Date.UTC(2026, 6, 1)); // before ALL kickoffs
  const t = convexTest(schema, modules);
  const contestantId = await t.run(async (ctx) => {
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "X",
      r32Locked: false,
      r16Locked: true,
    });
    const { hashPin } = await import("../../convex/lib/crypto");
    return await ctx.db.insert("contestants", {
      firstName: "Force",
      lastName: "Locked",
      pinHash: await hashPin("1111"),
      submitted: false,
    });
  });
  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [pick("SF-1")],
      submit: false,
    }),
  ).rejects.toThrow("SF-1 is locked — kickoff has passed.");
  // R32 tutorial not affected by r16Locked:
  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [pick("R32-1")],
      submit: false,
    }),
  ).resolves.toBe("ok");
});

test("resending the identical stored pick for a locked slot alongside a new open-slot pick succeeds, with no duplicate row for the locked slot", async () => {
  vi.setSystemTime(AFTER_R16_BEFORE_QF);
  const t = convexTest(schema, modules);
  const contestantId = await seedWithStoredPick(t, "R16-1", "AAA");

  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [pick("R16-1"), pick("QF-1")], // identical resend + new open pick
      submit: false,
    }),
  ).resolves.toBe("ok");

  const saved = await t.run(async (ctx) =>
    ctx.db
      .query("picks")
      .withIndex("by_contestant", (q) => q.eq("contestantId", contestantId))
      .collect(),
  );
  expect(saved).toHaveLength(2);
  const bySlot = Object.fromEntries(saved.map((p) => [p.slot, p]));
  expect(bySlot["R16-1"]).toBeDefined();
  expect(bySlot["R16-1"].winner).toBe("AAA");
  expect(bySlot["QF-1"]).toBeDefined();
  expect(bySlot["QF-1"].winner).toBe("AAA");
  // No duplicate row for the locked slot:
  expect(saved.filter((p) => p.slot === "R16-1")).toHaveLength(1);
});

test("changing the winner of a locked-slot pick rejects with the slot-named error, and stored picks are unchanged", async () => {
  vi.setSystemTime(AFTER_R16_BEFORE_QF);
  const t = convexTest(schema, modules);
  const contestantId = await seedWithStoredPick(t, "R16-1", "AAA");

  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [{ slot: "R16-1", winner: "BBB", mode: "simple" as const }],
      submit: false,
    }),
  ).rejects.toThrow("R16-1 is locked — kickoff has passed.");

  const saved = await t.run(async (ctx) =>
    ctx.db
      .query("picks")
      .withIndex("by_contestant", (q) => q.eq("contestantId", contestantId))
      .collect(),
  );
  expect(saved).toHaveLength(1);
  expect(saved[0].slot).toBe("R16-1");
  expect(saved[0].winner).toBe("AAA");
});

test("a brand-new pick on a locked slot with no stored counterpart rejects", async () => {
  vi.setSystemTime(AFTER_R16_BEFORE_QF);
  const t = convexTest(schema, modules);
  // Contestant has a stored pick on R16-1, but none on R16-3.
  const contestantId = await seedWithStoredPick(t, "R16-1", "AAA");

  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [pick("R16-1"), pick("R16-3")], // R16-3 has no stored counterpart
      submit: false,
    }),
  ).rejects.toThrow("R16-3 is locked — kickoff has passed.");

  // Verify DB state: R16-1 unchanged, no R16-3 created.
  const saved = await t.run(async (ctx) =>
    ctx.db
      .query("picks")
      .withIndex("by_contestant", (q) => q.eq("contestantId", contestantId))
      .collect(),
  );
  expect(saved).toHaveLength(1);
  expect(saved[0].slot).toBe("R16-1");
  expect(saved[0].winner).toBe("AAA");
});

test("omitting the locked-slot pick from the payload still preserves it (replace-all does not delete it)", async () => {
  vi.setSystemTime(AFTER_R16_BEFORE_QF);
  const t = convexTest(schema, modules);
  const contestantId = await seedWithStoredPick(t, "R16-1", "AAA");

  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [pick("QF-1")], // R16-1 omitted entirely
      submit: false,
    }),
  ).resolves.toBe("ok");

  const saved = await t.run(async (ctx) =>
    ctx.db
      .query("picks")
      .withIndex("by_contestant", (q) => q.eq("contestantId", contestantId))
      .collect(),
  );
  expect(saved).toHaveLength(2);
  const bySlot = Object.fromEntries(saved.map((p) => [p.slot, p]));
  expect(bySlot["R16-1"]).toBeDefined();
  expect(bySlot["R16-1"].winner).toBe("AAA");
  expect(bySlot["QF-1"]).toBeDefined();
});
