// Employee auth lifecycle: claim → sign in → change PIN → forgot-PIN flow.
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";

const modules = import.meta.glob("../../convex/**/*.ts");

async function seedEmployee(
  t: ReturnType<typeof convexTest>,
  overrides: Partial<{ employeeCode: string; firstName: string; lastName: string; active: boolean }> = {},
) {
  return await t.run(async (ctx) =>
    ctx.db.insert("employees", {
      employeeCode: "E100",
      firstName: "Jordan",
      lastName: "Lee",
      active: true,
      ...overrides,
    }),
  );
}

test("claim on an unknown ID rejects with a roster hint", async () => {
  const t = convexTest(schema, modules);
  await expect(
    t.mutation(api.access.claim, { employeeCode: "E999", pin: "1234" }),
  ).rejects.toThrow("ask a manager to add you");
});

test("claim sets the PIN and sign-in works from then on; codes are case/space-insensitive", async () => {
  const t = convexTest(schema, modules);
  await seedEmployee(t);
  const claimed = await t.mutation(api.access.claim, { employeeCode: " e100 ", pin: "1234" });
  expect(claimed.firstName).toBe("Jordan");
  const signedIn = await t.mutation(api.access.signIn, { employeeCode: "E100", pin: "1234" });
  expect(signedIn.employeeId).toBe(claimed.employeeId);
  expect(signedIn.mustChangePin).toBe(false);
});

test("claiming an already-claimed ID throws the verbatim ALREADY_CLAIMED token", async () => {
  const t = convexTest(schema, modules);
  await seedEmployee(t);
  await t.mutation(api.access.claim, { employeeCode: "E100", pin: "1234" });
  await expect(
    t.mutation(api.access.claim, { employeeCode: "E100", pin: "9999" }),
  ).rejects.toThrow("ALREADY_CLAIMED");
  // The original PIN still works — the second claim changed nothing.
  await expect(
    t.mutation(api.access.signIn, { employeeCode: "E100", pin: "1234" }),
  ).resolves.toMatchObject({ firstName: "Jordan" });
});

test("sign-in on an unclaimed ID throws the verbatim NOT_CLAIMED token", async () => {
  const t = convexTest(schema, modules);
  await seedEmployee(t);
  await expect(
    t.mutation(api.access.signIn, { employeeCode: "E100", pin: "1234" }),
  ).rejects.toThrow("NOT_CLAIMED");
});

test("wrong PIN rejects; non-4-digit claim PIN rejects", async () => {
  const t = convexTest(schema, modules);
  await seedEmployee(t);
  await expect(
    t.mutation(api.access.claim, { employeeCode: "E100", pin: "12" }),
  ).rejects.toThrow("PIN must be 4 digits.");
  await t.mutation(api.access.claim, { employeeCode: "E100", pin: "1234" });
  await expect(
    t.mutation(api.access.signIn, { employeeCode: "E100", pin: "4321" }),
  ).rejects.toThrow("Wrong PIN.");
});

test("inactive employees can neither claim nor sign in", async () => {
  const t = convexTest(schema, modules);
  await seedEmployee(t, { active: false });
  await expect(
    t.mutation(api.access.claim, { employeeCode: "E100", pin: "1234" }),
  ).rejects.toThrow("inactive");
  await expect(
    t.mutation(api.access.signIn, { employeeCode: "E100", pin: "1234" }),
  ).rejects.toThrow("inactive");
});

test("changePin requires the current PIN and swaps it", async () => {
  const t = convexTest(schema, modules);
  await seedEmployee(t);
  const { employeeId } = await t.mutation(api.access.claim, { employeeCode: "E100", pin: "1234" });
  await expect(
    t.mutation(api.access.changePin, { employeeId, currentPin: "0000", newPin: "5678" }),
  ).rejects.toThrow("Wrong PIN.");
  await t.mutation(api.access.changePin, { employeeId, currentPin: "1234", newPin: "5678" });
  await expect(
    t.mutation(api.access.signIn, { employeeCode: "E100", pin: "5678" }),
  ).resolves.toMatchObject({ employeeId });
});

test("requestPinReset flags the employee; a successful sign-in clears the flag", async () => {
  const t = convexTest(schema, modules);
  const id = await seedEmployee(t);
  await t.mutation(api.access.claim, { employeeCode: "E100", pin: "1234" });
  await t.mutation(api.access.requestPinReset, { employeeCode: "E100" });
  let row = await t.run(async (ctx) => ctx.db.get(id));
  expect(row?.pinResetRequestedAt).toBeTypeOf("number");
  await t.mutation(api.access.signIn, { employeeCode: "E100", pin: "1234" });
  row = await t.run(async (ctx) => ctx.db.get(id));
  expect(row?.pinResetRequestedAt).toBeUndefined();
});

test("getEmployee returns profile without pinHash, null for missing", async () => {
  const t = convexTest(schema, modules);
  const id = await seedEmployee(t);
  const profile = await t.query(api.access.getEmployee, { employeeId: id });
  expect(profile).toMatchObject({ employeeCode: "E100", firstName: "Jordan" });
  expect(profile && "pinHash" in profile).toBe(false);
  expect(await t.query(api.access.getEmployee, {})).toBeNull();
});
