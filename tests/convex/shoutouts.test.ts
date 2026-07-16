// HUMANS BEING GREAT: the approval queue, claps, and manager curation.
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

const modules = import.meta.glob("../../convex/**/*.ts");

async function seed(t: ReturnType<typeof convexTest>) {
  const [{ adminId }] = await t.mutation(api.admin.setupAdmins, {
    admins: [{ username: "dana", displayName: "Dana", password: "hunter2" }],
  });
  const employeeId = await t.run(async (ctx) =>
    ctx.db.insert("employees", {
      employeeCode: "E100",
      firstName: "Jordan",
      lastName: "Lee",
      active: true,
    }),
  );
  const employee2 = await t.run(async (ctx) =>
    ctx.db.insert("employees", {
      employeeCode: "E200",
      firstName: "Priya",
      lastName: "N",
      active: true,
    }),
  );
  return { adminId: adminId as Id<"admins">, employeeId, employee2 };
}

test("employee shout-outs wait in the queue until a manager approves", async () => {
  const t = convexTest(schema, modules);
  const { adminId, employeeId } = await seed(t);
  await t.mutation(api.shoutouts.submit, {
    employeeId,
    to: "Mia K.",
    message: "Covered my shift last minute — total lifesaver.",
    date: "2026-07-20",
  });
  // Not on the Board yet…
  expect(await t.query(api.shoutouts.listApproved, {})).toHaveLength(0);
  const pending = await t.query(api.shoutouts.listPending, { adminId });
  expect(pending).toHaveLength(1);
  expect(pending[0]).toMatchObject({ to: "Mia K.", from: "Jordan", status: "pending" });

  await t.mutation(api.shoutouts.approve, { adminId, shoutoutId: pending[0]._id, award: "⭐ team player" });
  const board = await t.query(api.shoutouts.listApproved, {});
  expect(board).toHaveLength(1);
  expect(board[0]).toMatchObject({ to: "Mia K.", award: "⭐ team player", claps: 0 });
  expect(await t.query(api.shoutouts.listPending, { adminId })).toHaveLength(0);
});

test("dismiss deletes a pending shout-out", async () => {
  const t = convexTest(schema, modules);
  const { adminId, employeeId } = await seed(t);
  await t.mutation(api.shoutouts.submit, { employeeId, to: "X", message: "y", date: "2026-07-20" });
  const [p] = await t.query(api.shoutouts.listPending, { adminId });
  await t.mutation(api.shoutouts.dismiss, { adminId, shoutoutId: p._id });
  expect(await t.query(api.shoutouts.listPending, { adminId })).toHaveLength(0);
  expect(await t.query(api.shoutouts.listApproved, {})).toHaveLength(0);
});

test("manager posts skip the queue; claps are one per teammate", async () => {
  const t = convexTest(schema, modules);
  const { adminId, employeeId, employee2 } = await seed(t);
  await t.mutation(api.shoutouts.managerPost, {
    adminId,
    to: "Dev P.",
    message: "Hit 100% CSAT this week 🎉",
    date: "2026-07-20",
  });
  const [s] = await t.query(api.shoutouts.listApproved, {});
  expect(s.from).toBe("Dana");

  await t.mutation(api.shoutouts.clap, { employeeId, shoutoutId: s.shoutoutId });
  // Second clap from the same person is a no-op…
  const again = await t.mutation(api.shoutouts.clap, { employeeId, shoutoutId: s.shoutoutId });
  expect(again).toBe("already-clapped");
  // …but a different teammate counts.
  await t.mutation(api.shoutouts.clap, { employeeId: employee2, shoutoutId: s.shoutoutId });
  const [after] = await t.query(api.shoutouts.listApproved, {});
  expect(after.claps).toBe(2);
});

test("shoutout mutations reject bogus auth", async () => {
  const t = convexTest(schema, modules);
  const { adminId, employeeId } = await seed(t);
  await t.mutation(api.shoutouts.submit, { employeeId, to: "X", message: "y", date: "2026-07-20" });
  const [p] = await t.query(api.shoutouts.listPending, { adminId });
  await t.run(async (ctx) => ctx.db.delete(adminId));
  await expect(t.mutation(api.shoutouts.approve, { adminId, shoutoutId: p._id })).rejects.toThrow("Admin not found.");
  await expect(t.query(api.shoutouts.listPending, { adminId })).rejects.toThrow("Manager not found.");
});
