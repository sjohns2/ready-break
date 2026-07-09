import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ConvexError } from "convex/values";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";

const modules = import.meta.glob("../../convex/**/*.ts");

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

// Convex redacts plain `Error` messages on prod deployments — only
// `ConvexError.data` reaches the client. These tests pin the user-facing
// throws to ConvexError with the message as string data, which the client
// reads via `e.data`.

async function seedSettings(t: ReturnType<typeof convexTest>) {
  await t.run(async (ctx) => {
    await ctx.db.insert("settings", {
      key: "main",
      accessCode: "X",
      r32Locked: false,
      r16Locked: false,
    });
  });
}

function expectConvexError(data: string | RegExp) {
  return (e: unknown) =>
    e instanceof ConvexError &&
    typeof e.data === "string" &&
    (typeof data === "string" ? e.data === data : data.test(e.data));
}

test("join with a taken name rejects with ConvexError data NAME_TAKEN", async () => {
  vi.setSystemTime(Date.UTC(2026, 6, 1)); // well before the Final — joining open
  const t = convexTest(schema, modules);
  await seedSettings(t);
  await t.mutation(api.access.join, {
    code: "X",
    firstName: "Ada",
    lastName: "Lovelace",
    pin: "1234",
  });
  await expect(
    t.mutation(api.access.join, {
      code: "X",
      firstName: "Ada",
      lastName: "Lovelace",
      pin: "9999",
    }),
  ).rejects.toSatisfy(expectConvexError("NAME_TAKEN"));
});

test("join with a wrong access code rejects with ConvexError data", async () => {
  vi.setSystemTime(Date.UTC(2026, 6, 1));
  const t = convexTest(schema, modules);
  await seedSettings(t);
  await expect(
    t.mutation(api.access.join, {
      code: "WRONG",
      firstName: "Ada",
      lastName: "Lovelace",
      pin: "1234",
    }),
  ).rejects.toSatisfy(expectConvexError("Wrong access code."));
});

test("recover with a wrong PIN rejects with ConvexError data", async () => {
  vi.setSystemTime(Date.UTC(2026, 6, 1));
  const t = convexTest(schema, modules);
  await seedSettings(t);
  await t.mutation(api.access.join, {
    code: "X",
    firstName: "Ada",
    lastName: "Lovelace",
    pin: "1234",
  });
  await expect(
    t.mutation(api.access.recover, {
      firstName: "Ada",
      lastName: "Lovelace",
      pin: "0000",
    }),
  ).rejects.toSatisfy(expectConvexError("Wrong PIN."));
});

test("savePicks on a locked slot rejects with the slot-named ConvexError", async () => {
  vi.setSystemTime(Date.UTC(2026, 6, 8)); // after all R16 kickoffs
  const t = convexTest(schema, modules);
  await seedSettings(t);
  const contestantId = await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    return await ctx.db.insert("contestants", {
      firstName: "Lock",
      lastName: "Tester",
      pinHash: await hashPin("1111"),
      submitted: false,
    });
  });
  await expect(
    t.mutation(api.picks.savePicks, {
      contestantId,
      picks: [{ slot: "R16-1", winner: "AAA", mode: "simple" as const }],
      submit: false,
    }),
  ).rejects.toSatisfy(expectConvexError(/R16-1 is locked — kickoff has passed\./));
});

test("admin login with a wrong password rejects with ConvexError data", async () => {
  const t = convexTest(schema, modules);
  await t.run(async (ctx) => {
    const { hashPin } = await import("../../convex/lib/crypto");
    await ctx.db.insert("admins", {
      username: "steve",
      displayName: "Steve",
      passwordHash: await hashPin("correct-horse"),
    });
  });
  await expect(
    t.mutation(api.admin.login, { username: "steve", password: "nope" }),
  ).rejects.toSatisfy(expectConvexError("Wrong password."));
});

test("admin mutations with a deleted adminId reject with ConvexError data", async () => {
  const t = convexTest(schema, modules);
  const adminId = await t.run(async (ctx) => {
    const id = await ctx.db.insert("admins", {
      username: "gone",
      displayName: "Gone",
      passwordHash: "pbkdf2$100000$ZZZZ$QQQQ",
    });
    await ctx.db.delete(id);
    return id;
  });
  await expect(
    t.mutation(api.admin.seedTeams, { adminId, matchups: [] }),
  ).rejects.toSatisfy(expectConvexError("Admin not found."));
});
