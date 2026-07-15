// Manager surface: seeding, login, roster management, employee PIN resets.
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

const modules = import.meta.glob("../../convex/**/*.ts");

async function seedManager(t: ReturnType<typeof convexTest>) {
  const [{ adminId }] = await t.mutation(api.admin.setupAdmins, {
    admins: [{ username: "sam", displayName: "Sam", password: "hunter2" }],
  });
  return adminId as Id<"admins">;
}

test("setupAdmins seeds once and rejects re-runs; login verifies the password", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedManager(t);
  await expect(
    t.mutation(api.admin.setupAdmins, {
      admins: [{ username: "x", displayName: "X", password: "y" }],
    }),
  ).rejects.toThrow("already seeded");
  const r = await t.mutation(api.admin.login, { username: "sam", password: "hunter2" });
  expect(r.adminId).toBe(adminId);
  await expect(
    t.mutation(api.admin.login, { username: "sam", password: "wrong" }),
  ).rejects.toThrow("Wrong password.");
});

test("addEmployees normalizes codes, skips duplicates and blank rows", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedManager(t);
  const first = await t.mutation(api.admin.addEmployees, {
    adminId,
    employees: [
      { employeeCode: " e100 ", firstName: "Jordan", lastName: "Lee" },
      { employeeCode: "E200", firstName: "Sam", lastName: "Ortiz" },
      { employeeCode: "", firstName: "Nobody", lastName: "" },
    ],
  });
  expect(first.added).toEqual(["E100", "E200"]);
  expect(first.skipped).toEqual(["(blank)"]);
  // Re-pasting the same roster is a no-op.
  const again = await t.mutation(api.admin.addEmployees, {
    adminId,
    employees: [{ employeeCode: "e100", firstName: "Jordan", lastName: "Lee" }],
  });
  expect(again.added).toEqual([]);
  expect(again.skipped).toEqual(["E100"]);
});

test("roster mutations reject a bogus adminId", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedManager(t);
  // A deleted manager row no longer authorizes anything.
  await t.run(async (ctx) => ctx.db.delete(adminId));
  await expect(
    t.mutation(api.admin.addEmployees, {
      adminId,
      employees: [{ employeeCode: "E1", firstName: "A", lastName: "B" }],
    }),
  ).rejects.toThrow("Admin not found.");
});

test("resetEmployeePin issues a temp PIN that forces a change on sign-in", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedManager(t);
  await t.mutation(api.admin.addEmployees, {
    adminId,
    employees: [{ employeeCode: "E100", firstName: "Jordan", lastName: "Lee" }],
  });
  await t.mutation(api.access.claim, { employeeCode: "E100", pin: "1234" });
  const roster = await t.query(api.admin.listEmployees, { adminId });
  const employeeId = roster[0].employeeId;

  // Wrong manager password rejects.
  await expect(
    t.mutation(api.admin.resetEmployeePin, { adminId, password: "nope", employeeId }),
  ).rejects.toThrow("Wrong password.");

  const { tempPin } = await t.mutation(api.admin.resetEmployeePin, {
    adminId,
    password: "hunter2",
    employeeId,
  });
  expect(tempPin).toMatch(/^\d{4}$/);

  // Old PIN is dead; temp PIN signs in but demands a change.
  await expect(
    t.mutation(api.access.signIn, { employeeCode: "E100", pin: "1234" }),
  ).rejects.toThrow("Wrong PIN.");
  const r = await t.mutation(api.access.signIn, { employeeCode: "E100", pin: tempPin });
  expect(r.mustChangePin).toBe(true);
  await t.mutation(api.access.changePin, {
    employeeId: r.employeeId,
    currentPin: tempPin,
    newPin: "5678",
  });
  const after = await t.mutation(api.access.signIn, { employeeCode: "E100", pin: "5678" });
  expect(after.mustChangePin).toBe(false);
});

test("pendingPinResets lists open requests and reset clears them", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedManager(t);
  await t.mutation(api.admin.addEmployees, {
    adminId,
    employees: [{ employeeCode: "E100", firstName: "Jordan", lastName: "Lee" }],
  });
  await t.mutation(api.access.requestPinReset, { employeeCode: "E100" });
  const pending = await t.query(api.admin.pendingPinResets, { adminId });
  expect(pending).toHaveLength(1);
  await t.mutation(api.admin.resetEmployeePin, {
    adminId,
    password: "hunter2",
    employeeId: pending[0].employeeId,
  });
  expect(await t.query(api.admin.pendingPinResets, { adminId })).toHaveLength(0);
});

test("deactivated employees are blocked from signing in, reactivation restores access", async () => {
  const t = convexTest(schema, modules);
  const adminId = await seedManager(t);
  await t.mutation(api.admin.addEmployees, {
    adminId,
    employees: [{ employeeCode: "E100", firstName: "Jordan", lastName: "Lee" }],
  });
  await t.mutation(api.access.claim, { employeeCode: "E100", pin: "1234" });
  const roster = await t.query(api.admin.listEmployees, { adminId });
  await t.mutation(api.admin.setEmployeeActive, {
    adminId,
    employeeId: roster[0].employeeId,
    active: false,
  });
  await expect(
    t.mutation(api.access.signIn, { employeeCode: "E100", pin: "1234" }),
  ).rejects.toThrow("inactive");
  await t.mutation(api.admin.setEmployeeActive, {
    adminId,
    employeeId: roster[0].employeeId,
    active: true,
  });
  await expect(
    t.mutation(api.access.signIn, { employeeCode: "E100", pin: "1234" }),
  ).resolves.toMatchObject({ firstName: "Jordan" });
});
