import { convexTest } from "convex-test";
import { afterEach, expect, test, vi } from "vitest";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";

afterEach(() => vi.useRealTimers());

// Module map for convex-test. Glob picks up every function file under
// convex/, including the generated stubs that ship with Phase 02 testing.
const modules = import.meta.glob("../../convex/**/*.ts");

async function seedSettings(
  t: ReturnType<typeof convexTest>,
  opts: {
    accessCode?: string;
    r16Locked?: boolean;
    r16LockAt?: number;
  } = {},
) {
  await t.run(async (ctx) => {
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: opts.accessCode ?? "WORLDCUP",
      r16Locked: opts.r16Locked ?? false,
      r16LockAt: opts.r16LockAt,
    });
  });
}

test("join rejects when access code is wrong (case-insensitive)", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 6, 10)); // mid-tournament, before JOIN_CLOSES_AT
  const t = convexTest(schema, modules);
  await seedSettings(t, { accessCode: "WORLDCUP" });
  await expect(
    t.mutation(api.access.join, {
      code: "wrong",
      firstName: "A",
      lastName: "B",
      pin: "1234",
    }),
  ).rejects.toThrow(/wrong access code/i);

  // Case insensitive — lowercase input matches uppercase stored code.
  await expect(
    t.mutation(api.access.join, {
      code: "worldcup",
      firstName: "Case",
      lastName: "Insensitive",
      pin: "1234",
    }),
  ).resolves.toBeDefined();
});

test("join creates a contestant and stores a hash (never plaintext)", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 6, 10)); // mid-tournament, before JOIN_CLOSES_AT
  const t = convexTest(schema, modules);
  await seedSettings(t, { accessCode: "WORLDCUP" });

  const result = await t.mutation(api.access.join, {
    code: "WORLDCUP",
    firstName: "Alice",
    lastName: "Anders",
    pin: "4321",
  });

  // Phase 02 contract: return shape wraps the contestant id so the client can
  // route to dashboard or recover without a second query.
  expect(result).toMatchObject({ contestantId: expect.any(String) });

  const row = await t.run(async (ctx) => {
    return await ctx.db.query("contestants").first();
  });
  expect(row).not.toBeNull();
  expect(row!.pinHash).toMatch(/^pbkdf2\$/);
  expect(row!.pinHash).not.toBe("4321");
  expect(row!.pinHash.length).toBeGreaterThan(20);
  expect(row!.submitted).toBe(false);
});

test("join throws NAME_TAKEN when a contestant with that name exists", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 6, 10)); // mid-tournament, before JOIN_CLOSES_AT
  const t = convexTest(schema, modules);
  await seedSettings(t, { accessCode: "WORLDCUP" });
  await t.mutation(api.access.join, {
    code: "WORLDCUP",
    firstName: "Alex",
    lastName: "Lopez",
    pin: "1234",
  });

  await expect(
    t.mutation(api.access.join, {
      code: "WORLDCUP",
      firstName: "Alex",
      lastName: "Lopez",
      pin: "5678",
    }),
  ).rejects.toThrow("NAME_TAKEN");
});

test("join stays open mid-tournament even after early kickoffs (latecomers welcome)", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 6, 10)); // mid-tournament: R16 done, QFs underway
  const t = convexTest(schema, modules);
  await seedSettings(t, {
    accessCode: "WORLDCUP",
    r16LockAt: Date.UTC(2026, 6, 4, 17), // legacy lock, passed — must be ignored
  });
  await expect(
    t.mutation(api.access.join, {
      code: "WORLDCUP",
      firstName: "Late",
      lastName: "Comer",
      pin: "1234",
    }),
  ).resolves.toBeDefined();
});

test("join closes at the Final's kickoff", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 6, 19, 19)); // Final kickoff
  const t = convexTest(schema, modules);
  await seedSettings(t, { accessCode: "WORLDCUP" });
  await expect(
    t.mutation(api.access.join, {
      code: "WORLDCUP",
      firstName: "Too",
      lastName: "Late",
      pin: "1234",
    }),
  ).rejects.toThrow("Joining is closed — the Final has kicked off.");
});

test("manual r16Locked emergency switch still closes joining", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 6, 10));
  const t = convexTest(schema, modules);
  await seedSettings(t, { accessCode: "WORLDCUP", r16Locked: true });
  await expect(
    t.mutation(api.access.join, {
      code: "WORLDCUP",
      firstName: "Force",
      lastName: "Closed",
      pin: "1234",
    }),
  ).rejects.toThrow("Joining is closed — the Final has kicked off.");
});

// ----- Task 2 — recover ---------------------------------------------------

test("recover returns the existing contestantId on correct PIN", async () => {
  vi.useFakeTimers();
  vi.setSystemTime(Date.UTC(2026, 6, 10)); // mid-tournament, before JOIN_CLOSES_AT
  const t = convexTest(schema, modules);
  await seedSettings(t, { accessCode: "WORLDCUP" });
  const created = await t.mutation(api.access.join, {
    code: "WORLDCUP",
    firstName: "Alex",
    lastName: "Lopez",
    pin: "1234",
  });

  const recovered = await t.mutation(api.access.recover, {
    firstName: "Alex",
    lastName: "Lopez",
    pin: "1234",
  });
  expect(recovered).toMatchObject({
    contestantId: created.contestantId,
    mustChangePin: false,
  });
});

test("recover surfaces mustChangePin=true after an admin temp-PIN reset", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("contestants", {
      firstName: "Tempy",
      lastName: "Pin",
      pinHash: await hashPin("7777"),
      submitted: false,
      mustChangePin: true,
    });
  });

  const recovered = await t.mutation(api.access.recover, {
    firstName: "Tempy",
    lastName: "Pin",
    pin: "7777",
  });
  expect(recovered).toMatchObject({ mustChangePin: true });
});

test("recover rejects on wrong PIN", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await ctx.db.insert("settings", { key: "main", accessCode: "WORLDCUP", r16Locked: false });
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("contestants", {
      firstName: "Alex",
      lastName: "Lopez",
      pinHash: await hashPin("1234"),
      submitted: false,
    });
  });

  await expect(
    t.mutation(api.access.recover, {
      firstName: "Alex",
      lastName: "Lopez",
      pin: "0000",
    }),
  ).rejects.toThrow(/wrong pin/i);
});

test("recover throws when the name is unknown", async () => {
  const t = convexTest(schema, modules);
  await seedSettings(t, { accessCode: "WORLDCUP" });
  await expect(
    t.mutation(api.access.recover, {
      firstName: "Nobody",
      lastName: "Here",
      pin: "1234",
    }),
  ).rejects.toThrow(/not found/i);
});

test("recover with the correct PIN clears a pending forgot-PIN request", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("contestants", {
      firstName: "Stale",
      lastName: "Request",
      pinHash: await hashPin("7777"),
      submitted: false,
      pinResetRequestedAt: 1234,
    });
  });

  await t.mutation(api.access.recover, {
    firstName: "Stale",
    lastName: "Request",
    pin: "7777",
  });

  const row = await t.run(async (ctx) => ctx.db.query("contestants").first());
  expect(row?.pinResetRequestedAt).toBeUndefined();
});

// ----- Task 3 — setupAdmins ----------------------------------------------

test("setupAdmins rejects when admins already seeded (ADR 0007)", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await ctx.db.insert("admins", {
      username: "seed",
      displayName: "Seed",
      passwordHash: "pbkdf2$100000$AAAA$BBBB",
    });
  });

  await expect(
    t.mutation(api.access.setupAdmins, {
      admins: [
        { username: "second", displayName: "Second", password: "abcdefgh" },
      ],
    }),
  ).rejects.toThrow(/already seeded/i);
});

test("setupAdmins seeds two admins when count is zero", async () => {
  const t = convexTest(schema, modules);
  const result = await t.mutation(api.access.setupAdmins, {
    admins: [
      { username: "organizer", displayName: "Org", password: "organizer-pw" },
      { username: "coworker", displayName: "Coworker", password: "coworker-pw" },
    ],
  });

  expect(result).toMatchObject([
    { username: "organizer", adminId: expect.any(String) },
    { username: "coworker", adminId: expect.any(String) },
  ]);

  const rows = await t.run(async (ctx) => ctx.db.query("admins").collect());
  expect(rows).toHaveLength(2);
  expect(rows.find((r) => r.username === "organizer")!.passwordHash).toMatch(/^pbkdf2\$/);
  expect(rows.find((r) => r.username === "coworker")!.passwordHash).toMatch(/^pbkdf2\$/);
});

test("setupAdmins hashes passwords (no plaintext stored)", async () => {
  const t = convexTest(schema, modules);
  await t.mutation(api.access.setupAdmins, {
    admins: [
      { username: "organizer", displayName: "Org", password: "organizer-pw" },
      { username: "coworker", displayName: "Coworker", password: "coworker-pw" },
    ],
  });

  const rows = await t.run(async (ctx) => ctx.db.query("admins").collect());
  for (const r of rows) {
    expect(r.passwordHash).not.toBe(`${r.username}-pw`);
    expect(r.passwordHash.startsWith("pbkdf2$")).toBe(true);
  }
});

// ----- Task 4 — isSeeded --------------------------------------------------

test("isSeeded returns adminsSeeded=false on fresh deployment", async () => {
  const t = convexTest(schema, modules);
  const seeded = await t.query(api.access.isSeeded, {});
  expect(seeded).toEqual({ adminsSeeded: false, accessCode: null });
});

test("isSeeded returns adminsSeeded=true after setupAdmins", async () => {
  const t = convexTest(schema, modules);
  await t.mutation(api.access.setupAdmins, {
    admins: [
      { username: "organizer", displayName: "Org", password: "organizer-pw" },
    ],
  });
  const seeded = await t.query(api.access.isSeeded, {});
  expect(seeded).toEqual({ adminsSeeded: true, accessCode: null });
});

test("isSeeded exposes the accessCode (used by the QR fallback)", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "QUADCUP",
      r16Locked: false,
    });
  });
  const seeded = await t.query(api.access.isSeeded, {});
  expect(seeded).toEqual({ adminsSeeded: false, accessCode: "QUADCUP" });
});

// ----- Task 5 — getSettings extension -----------------------------------

test("getSettings returns accessCodeValid:false and accessCode:null when no settings row", async () => {
  const t = convexTest(schema, modules);
  const s = await t.query(api.access.getSettings, {});
  expect(s.accessCodeValid).toBe(false);
  expect(s.accessCode).toBeNull();
  expect(s.r16Locked).toBe(false);
  expect(s.r32Locked).toBe(false);
});

test("getSettings returns accessCodeValid:true and the literal accessCode after setup", async () => {
  const t = convexTest(schema, modules);
  await seedSettings(t, { accessCode: "TEST-CODE" });
  const s = await t.query(api.access.getSettings, {});
  expect(s.accessCode).toBe("TEST-CODE");
  expect(s.accessCodeValid).toBe(true);
});

test("getSettings always returns the accessCodeValid boolean (never undefined)", async () => {
  // The gate UI keys off `accessCodeValid` being a real boolean, so the
  // null-settings branch must normalise the field explicitly.
  const t = convexTest(schema, modules);
  const s = await t.query(api.access.getSettings, {});
  expect(typeof s.accessCodeValid).toBe("boolean");
});

// ----- PIN reset request (2026-07 spec) ------------------------------------

test("requestPinReset stamps a pending request for an existing name", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("contestants", {
      firstName: "Rita",
      lastName: "Reset",
      pinHash: await hashPin("1111"),
      submitted: false,
    });
  });

  await t.mutation(api.access.requestPinReset, {
    firstName: " Rita ", // trimmed, matching join/recover semantics
    lastName: "Reset",
  });

  const row = await t.run(async (ctx) => ctx.db.query("contestants").first());
  expect(row?.pinResetRequestedAt).toEqual(expect.any(Number));
});

test("requestPinReset re-request refreshes the timestamp (idempotent queue)", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("contestants", {
      firstName: "Rita",
      lastName: "Reset",
      pinHash: await hashPin("1111"),
      submitted: false,
    });
  });

  await t.mutation(api.access.requestPinReset, { firstName: "Rita", lastName: "Reset" });
  const first = await t.run(async (ctx) => ctx.db.query("contestants").first());
  await t.mutation(api.access.requestPinReset, { firstName: "Rita", lastName: "Reset" });
  const second = await t.run(async (ctx) => ctx.db.query("contestants").first());

  // Still a single contestant row; timestamp moved forward (or equal on a
  // same-millisecond run).
  expect(second?.pinResetRequestedAt).toBeGreaterThanOrEqual(
    first?.pinResetRequestedAt ?? Infinity,
  );
});

test("requestPinReset throws for unknown names", async () => {
  const t = convexTest(schema, modules);
  await expect(
    t.mutation(api.access.requestPinReset, { firstName: "No", lastName: "Body" }),
  ).rejects.toThrow(/no bracket found/i);
});

// ----- changePin (2026-07 spec) ---------------------------------------------

async function seedTempPinContestant(t: ReturnType<typeof convexTest>) {
  return await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    return await ctx.db.insert("contestants", {
      firstName: "Change",
      lastName: "Me",
      pinHash: await hashPin("0000"),
      submitted: false,
      mustChangePin: true,
    });
  });
}

test("changePin swaps the hash and clears mustChangePin", async () => {
  const t = convexTest(schema, modules);
  const contestantId = await seedTempPinContestant(t);

  await t.mutation(api.access.changePin, {
    contestantId,
    currentPin: "0000",
    newPin: "4242",
  });

  const row = await t.run(async (ctx) => ctx.db.get(contestantId));
  const { verifyPin } = await import("../../convex/lib/crypto");
  expect(await verifyPin("4242", row!.pinHash)).toBe(true);
  expect(await verifyPin("0000", row!.pinHash)).toBe(false);
  expect(row?.mustChangePin).toBeUndefined();
});

test("changePin rejects a wrong current PIN", async () => {
  const t = convexTest(schema, modules);
  const contestantId = await seedTempPinContestant(t);
  await expect(
    t.mutation(api.access.changePin, {
      contestantId,
      currentPin: "9999",
      newPin: "4242",
    }),
  ).rejects.toThrow(/wrong pin/i);
});

test("changePin rejects a malformed new PIN", async () => {
  const t = convexTest(schema, modules);
  const contestantId = await seedTempPinContestant(t);
  await expect(
    t.mutation(api.access.changePin, {
      contestantId,
      currentPin: "0000",
      newPin: "12a",
    }),
  ).rejects.toThrow(/pin must be 4 digits/i);
});
