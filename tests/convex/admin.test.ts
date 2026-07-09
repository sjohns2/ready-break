import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import type { Id } from "../../convex/_generated/dataModel";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";

// vitest supports `import.meta.glob`; passing the explicit modules map avoids
// the convex-test built-in default glob which doesn't resolve under vitest.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const modules = (import.meta as any).glob("../../convex/**/*.ts") as Record<string, () => Promise<unknown>>;

// convex-test shares an in-memory DB across `convexTest()` calls in the same
// process, so each test gets its own fresh instance to avoid cross-test
// leakage on `unique()` indexes (settings.key, results.slot, etc.).
function makeT() {
  return convexTest({ schema, modules });
}

// Returns a stale but well-formed admin id (Convex's `v.id("admins")` validator
// rejects arbitrary strings, so we have to create + delete to obtain one).
async function makeStaleAdminId(
  t: ReturnType<typeof makeT>,
): Promise<Id<"admins">> {
  const id = await t.run(async (ctx) => {
    return await ctx.db.insert("admins", {
      username: "stale",
      displayName: "Stale",
      passwordHash: "x",
    });
  });
  await t.run(async (ctx) => {
    await ctx.db.delete(id);
  });
  return id;
}

// =====================================================================
// assertAdmin (lib/admin.ts) — pure unit-style integration test
// =====================================================================

test("assertAdmin throws when adminId doesn't exist", async () => {
  const t = makeT();
  const { assertAdmin } = await import("../../convex/lib/admin");
  const adminId = await makeStaleAdminId(t);
  await t.run(async (ctx) => {
    await expect(assertAdmin(ctx, adminId)).rejects.toThrow(/admin not found/i);
  });
});

test("assertAdmin returns the admin row when id is valid", async () => {
  const t = makeT();
  const { assertAdmin } = await import("../../convex/lib/admin");
  const adminId = await t.run(async (ctx) => {
    return await ctx.db.insert("admins", {
      username: "u2",
      displayName: "U2",
      passwordHash: "x",
    });
  });
  await t.run(async (ctx) => {
    const row = await assertAdmin(ctx, adminId);
    expect(row._id).toBe(adminId);
    expect(row.username).toBe("u2");
  });
});

test("assertAdminWithPassword verifies the password and returns the row", async () => {
  const t = makeT();
  const { assertAdminWithPassword } = await import("../../convex/lib/admin");
  const { hashPin, verifyPin } = await import("../../convex/lib/crypto");
  const adminId = await t.run(async (ctx) => {
    const passwordHash = await hashPin("password1");
    return await ctx.db.insert("admins", {
      username: "u3",
      displayName: "U3",
      passwordHash,
    });
  });
  await t.run(async (ctx) => {
    const row = await assertAdminWithPassword(ctx, adminId, "password1", verifyPin);
    expect(row._id).toBe(adminId);
  });
  await t.run(async (ctx) => {
    await expect(
      assertAdminWithPassword(ctx, adminId, "wrong", verifyPin),
    ).rejects.toThrow(/wrong password/i);
  });
});

// =====================================================================
// admin.login (convex/admin.ts) — exercises via the mutation surface
// =====================================================================

test("login returns adminId + displayName on correct password", async () => {
  const t = makeT();
  await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "WC",
      r32Locked: false,
      r16Locked: false,
      r16LockAt: undefined,
      r32LockAt: undefined,
    });
    await ctx.db.insert("admins", {
      username: "alice",
      displayName: "Alice",
      passwordHash: await hashPin("password1"),
    });
  });
  const result = await t.mutation(api.admin.login, {
    username: "alice",
    password: "password1",
  });
  expect(result.adminId).toBeDefined();
  expect(result.displayName).toBe("Alice");
});

test("login rejects wrong password", async () => {
  const t = makeT();
  await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("admins", {
      username: "bob",
      displayName: "Bob",
      passwordHash: await hashPin("password2"),
    });
  });
  await expect(
    t.mutation(api.admin.login, { username: "bob", password: "wrong" }),
  ).rejects.toThrow(/wrong password/i);
});

test("login rejects unknown username", async () => {
  const t = makeT();
  await expect(
    t.mutation(api.admin.login, { username: "ghost", password: "x" }),
  ).rejects.toThrow(/admin not found/i);
});

// =====================================================================
// Re-author: every admin mutation requires a valid adminId
// =====================================================================

test("verifySession returns false for a stale adminId", async () => {
  const t = makeT();
  const staleId = await makeStaleAdminId(t);
  const ok = await t.query(api.admin.verifySession, { adminId: staleId });
  expect(ok).toBe(false);
});

test("verifySession returns true for a valid adminId", async () => {
  const t = makeT();
  const adminId = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    return await ctx.db.insert("admins", {
      username: "v",
      displayName: "V",
      passwordHash: await hashPin("pw"),
    });
  });
  const ok = await t.query(api.admin.verifySession, { adminId });
  expect(ok).toBe(true);
});

test("seedTeams rejects with stale adminId", async () => {
  const t = makeT();
  const staleId = await makeStaleAdminId(t);
  await t.run(async (ctx) => {
    await ctx.db.insert("results", { slot: "R32-1" });
  });
  await expect(
    t.mutation(api.admin.seedTeams, {
      adminId: staleId,
      matchups: [{ slot: "R32-1", teamA: "A", teamB: "B" }],
    }),
  ).rejects.toThrow(/admin not found/i);
});

test("seedTeams accepts a valid adminId and patches results rows", async () => {
  const t = makeT();
  const adminId = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("results", { slot: "R32-1" });
    return await ctx.db.insert("admins", {
      username: "seed",
      displayName: "Seed",
      passwordHash: await hashPin("pw"),
    });
  });
  await t.mutation(api.admin.seedTeams, {
    adminId,
    matchups: [{ slot: "R32-1", teamA: "Argentina", teamB: "Brazil" }],
  });
  await t.run(async (ctx) => {
    const row = await ctx.db
      .query("results")
      .withIndex("by_slot", (q) => q.eq("slot", "R32-1"))
      .unique();
    expect(row?.teamA).toBe("Argentina");
    expect(row?.teamB).toBe("Brazil");
  });
});

test("setLock auto-locks the round using the supplied adminId", async () => {
  const t = makeT();
  const adminId = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "WC",
      r32Locked: false,
      r16Locked: false,
      r16LockAt: undefined,
      r32LockAt: undefined,
    });
    return await ctx.db.insert("admins", {
      username: "lock",
      displayName: "Lock",
      passwordHash: await hashPin("pw"),
    });
  });
  await t.mutation(api.admin.setLock, {
    adminId,
    round: "R16",
    mode: "manual",
    value: true,
  });
  await t.run(async (ctx) => {
    const s = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    expect(s?.r16Locked).toBe(true);
  });
});

test("setResult rejects with stale adminId and records no activity", async () => {
  const t = makeT();
  const staleId = await makeStaleAdminId(t);
  await t.run(async (ctx) => {
    await ctx.db.insert("results", { slot: "R16-1", teamA: "A", teamB: "B" });
  });
  await expect(
    t.mutation(api.admin.setResult, {
      adminId: staleId,
      slot: "R16-1",
      winner: "A",
      result: "FT",
      winnerGoals: 1,
      loserGoals: 0,
    }),
  ).rejects.toThrow(/admin not found/i);
  await t.run(async (ctx) => {
    const acts = await ctx.db.query("adminActivity").collect();
    expect(acts.length).toBe(0);
  });
});

test("setResult patches the row and auto-advances the winner to QF-1", async () => {
  const t = makeT();
  const adminId = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("results", { slot: "R16-1", teamA: "A", teamB: "B" });
    await ctx.db.insert("results", { slot: "QF-1" });
    return await ctx.db.insert("admins", {
      username: "res",
      displayName: "Res",
      passwordHash: await hashPin("pw"),
    });
  });
  await t.mutation(api.admin.setResult, {
    adminId,
    slot: "R16-1",
    winner: "A",
    result: "FT",
    winnerGoals: 2,
    loserGoals: 1,
  });
  await t.run(async (ctx) => {
    const qf = await ctx.db
      .query("results")
      .withIndex("by_slot", (q) => q.eq("slot", "QF-1"))
      .unique();
    expect(qf?.teamA).toBe("A");
  });
});

test("updateCodes updates accessCode via adminId", async () => {
  const t = makeT();
  const adminId = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "OLD",
      r32Locked: false,
      r16Locked: false,
      r16LockAt: undefined,
      r32LockAt: undefined,
    });
    return await ctx.db.insert("admins", {
      username: "codes",
      displayName: "Codes",
      passwordHash: await hashPin("pw"),
    });
  });
  await t.mutation(api.admin.updateCodes, { adminId, accessCode: "NEW" });
  await t.run(async (ctx) => {
    const s = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    expect(s?.accessCode).toBe("NEW");
  });
});

// =====================================================================
// appendActivity + getRecentActivity (ADR 0001)
// =====================================================================

test("appendActivity records { actorAdminId, action, target?, at }", async () => {
  const t = makeT();
  const adminId = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("results", { slot: "R32-1" });
    return await ctx.db.insert("admins", {
      username: "log",
      displayName: "Log",
      passwordHash: await hashPin("pw"),
    });
  });
  await t.mutation(api.admin.seedTeams, {
    adminId,
    matchups: [{ slot: "R32-1", teamA: "A", teamB: "B" }],
  });
  await t.run(async (ctx) => {
    const acts = await ctx.db.query("adminActivity").collect();
    expect(acts.length).toBe(1);
    expect(acts[0].actorAdminId).toBe(adminId);
    expect(acts[0].action).toBe("seedTeams");
    expect(acts[0].target).toBe("1");
    expect(typeof acts[0].at).toBe("number");
  });
});

test("recent activity returns latest N entries actor-first", async () => {
  const t = makeT();
  const adminId = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "WC",
      r32Locked: false,
      r16Locked: false,
      r16LockAt: undefined,
      r32LockAt: undefined,
    });
    return await ctx.db.insert("admins", {
      username: "recent",
      displayName: "Recent",
      passwordHash: await hashPin("pw"),
    });
  });
  await t.mutation(api.admin.rotateAccessCode, { adminId, newCode: "X" });
  await t.mutation(api.admin.rotateAccessCode, { adminId, newCode: "Y" });
  await t.mutation(api.admin.rotateAccessCode, { adminId, newCode: "Z" });
  const latest = await t.query(api.admin.getRecentActivity, { limit: 2 });
  expect(latest.length).toBe(2);
  expect(latest[0].action).toBe("rotateAccessCode");
  expect(latest[1].action).toBe("rotateAccessCode");
  expect((latest[0].at ?? 0) >= (latest[1].at ?? 0)).toBe(true);
});

// =====================================================================
// Destructive ops with password re-prompt
// =====================================================================

test("resetPlayerPin issues a temp PIN, flags mustChangePin, clears the request", async () => {
  const t = makeT();
  const { adminId, contestantId } = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    const adminId = await ctx.db.insert("admins", {
      username: "pinreset",
      displayName: "PinReset",
      passwordHash: await hashPin("password1"),
    });
    const contestantId = await ctx.db.insert("contestants", {
      firstName: "Bob",
      lastName: "Jones",
      pinHash: await hashPin("0000"),
      submitted: false,
      pinResetRequestedAt: Date.now(),
    });
    return { adminId, contestantId };
  });

  const { tempPin } = await t.mutation(api.admin.resetPlayerPin, {
    adminId,
    password: "password1",
    contestantId,
  });

  expect(tempPin).toMatch(/^\d{4}$/);
  await t.run(async (ctx) => {
    const c = await ctx.db.get(contestantId);
    const { verifyPin } = await import("../../convex/lib/crypto");
    expect(await verifyPin(tempPin, c!.pinHash)).toBe(true);
    expect(await verifyPin("0000", c!.pinHash)).toBe(false);
    expect(c?.mustChangePin).toBe(true);
    expect(c?.pinResetRequestedAt).toBeUndefined();

    const activity = await ctx.db.query("adminActivity").collect();
    expect(activity).toHaveLength(1);
    expect(activity[0]).toMatchObject({
      actorAdminId: adminId,
      action: "resetPlayerPin",
      target: "Bob Jones",
    });
  });
});

test("resetPlayerPin rejects with wrong admin password re-prompt", async () => {
  const t = makeT();
  const { adminId, contestantId } = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    const adminId = await ctx.db.insert("admins", {
      username: "pinreset2",
      displayName: "PinReset2",
      passwordHash: await hashPin("password1"),
    });
    const contestantId = await ctx.db.insert("contestants", {
      firstName: "Bob",
      lastName: "Jones",
      pinHash: await hashPin("0000"),
      submitted: false,
    });
    return { adminId, contestantId };
  });
  await expect(
    t.mutation(api.admin.resetPlayerPin, {
      adminId,
      password: "wrong",
      contestantId,
    }),
  ).rejects.toThrow(/wrong password/i);
});

test("resetAdminPassword rotates one admin's password", async () => {
  const t = makeT();
  const adminId = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    return await ctx.db.insert("admins", {
      username: "rotate",
      displayName: "Rotate",
      passwordHash: await hashPin("oldpw"),
    });
  });
  await t.mutation(api.admin.resetAdminPassword, {
    adminId,
    password: "oldpw",
    targetAdminId: adminId,
    newPassword: "newpw",
  });
  await t.run(async (ctx) => {
    const a = await ctx.db.get(adminId);
    expect(a?.passwordHash).not.toBe("oldpw");
    const { verifyPin } = await import("../../convex/lib/crypto");
    expect(await verifyPin("newpw", a!.passwordHash)).toBe(true);
    expect(await verifyPin("oldpw", a!.passwordHash)).toBe(false);
  });
  const result = await t.mutation(api.admin.login, {
    username: "rotate",
    password: "newpw",
  });
  expect(result.adminId).toBe(adminId);
});

test("resetAdminPassword rejects wrong current password", async () => {
  const t = makeT();
  const adminId = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    return await ctx.db.insert("admins", {
      username: "rotate2",
      displayName: "Rotate2",
      passwordHash: await hashPin("oldpw"),
    });
  });
  await expect(
    t.mutation(api.admin.resetAdminPassword, {
      adminId,
      password: "wrong",
      targetAdminId: adminId,
      newPassword: "newpw",
    }),
  ).rejects.toThrow(/wrong password/i);
});

// =====================================================================
// rotateAccessCode (admin-only; no password re-prompt)
// =====================================================================

test("rotateAccessCode updates settings.accessCode", async () => {
  const t = makeT();
  const adminId = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "OLD",
      r32Locked: false,
      r16Locked: false,
      r16LockAt: undefined,
      r32LockAt: undefined,
    });
    return await ctx.db.insert("admins", {
      username: "rotacc",
      displayName: "RotAcc",
      passwordHash: await hashPin("pw"),
    });
  });
  await t.mutation(api.admin.rotateAccessCode, { adminId, newCode: "NEW" });
  await t.run(async (ctx) => {
    const s = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    expect(s?.accessCode).toBe("NEW");
  });
});

test("rotateAccessCode records an adminActivity entry", async () => {
  const t = makeT();
  const adminId = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "OLD",
      r32Locked: false,
      r16Locked: false,
      r16LockAt: undefined,
      r32LockAt: undefined,
    });
    return await ctx.db.insert("admins", {
      username: "rotacc2",
      displayName: "RotAcc2",
      passwordHash: await hashPin("pw"),
    });
  });
  await t.mutation(api.admin.rotateAccessCode, { adminId, newCode: "Q" });
  await t.run(async (ctx) => {
    const acts = await ctx.db.query("adminActivity").collect();
    expect(acts.length).toBe(1);
    expect(acts[0].action).toBe("rotateAccessCode");
    expect(acts[0].actorAdminId).toBe(adminId);
  });
});

// =====================================================================
// admin.isSeeded (used by the /admin page first-run path)
// =====================================================================

test("isSeeded returns false when no admins are seeded", async () => {
  const t = makeT();
  const r = await t.query(api.admin.isSeeded, {});
  expect(r.adminsSeeded).toBe(false);
});

test("isSeeded returns true after an admin is seeded", async () => {
  const t = makeT();
  await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("admins", {
      username: "iseed",
      displayName: "Iseed",
      passwordHash: await hashPin("pw"),
    });
  });
  const r = await t.query(api.admin.isSeeded, {});
  expect(r.adminsSeeded).toBe(true);
});

// =====================================================================
// PIN-reset queue queries (2026-07 spec)
// =====================================================================

async function seedAdminAndContestants(t: ReturnType<typeof makeT>) {
  return await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    const adminId = await ctx.db.insert("admins", {
      username: "queue",
      displayName: "Queue",
      passwordHash: await hashPin("password1"),
    });
    const zoeId = await ctx.db.insert("contestants", {
      firstName: "Zoe",
      lastName: "Late",
      pinHash: await hashPin("1111"),
      submitted: false,
      pinResetRequestedAt: 2000,
    });
    const alId = await ctx.db.insert("contestants", {
      firstName: "Al",
      lastName: "Early",
      pinHash: await hashPin("1111"),
      submitted: false,
      pinResetRequestedAt: 1000,
    });
    const quietId = await ctx.db.insert("contestants", {
      firstName: "Quiet",
      lastName: "NoRequest",
      pinHash: await hashPin("1111"),
      submitted: false,
    });
    return { adminId, zoeId, alId, quietId };
  });
}

test("pendingPinResets returns only open requests, oldest first", async () => {
  const t = makeT();
  const { adminId, zoeId, alId } = await seedAdminAndContestants(t);
  const pending = await t.query(api.admin.pendingPinResets, { adminId });
  expect(pending).toHaveLength(2);
  expect(pending[0]).toMatchObject({
    contestantId: alId,
    firstName: "Al",
    requestedAt: 1000,
  });
  expect(pending[1]).toMatchObject({ contestantId: zoeId, requestedAt: 2000 });
});

test("pendingPinResets rejects a stale adminId", async () => {
  const t = makeT();
  await seedAdminAndContestants(t);
  const staleId = await makeStaleAdminId(t);
  await expect(
    t.query(api.admin.pendingPinResets, { adminId: staleId }),
  ).rejects.toThrow(/admin not found/i);
});

test("listContestants returns everyone sorted by name", async () => {
  const t = makeT();
  const { adminId } = await seedAdminAndContestants(t);
  const all = await t.query(api.admin.listContestants, { adminId });
  expect(all.map((c) => c.firstName)).toEqual(["Al", "Quiet", "Zoe"]);
});