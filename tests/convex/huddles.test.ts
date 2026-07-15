// Huddle lifecycle: draft → publish → live section, plus the two employee
// interactions (icebreaker answers, shout-outs).
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

const modules = import.meta.glob("../../convex/**/*.ts");

async function seed(t: ReturnType<typeof convexTest>) {
  const [{ adminId }] = await t.mutation(api.admin.setupAdmins, {
    admins: [{ username: "sam", displayName: "Sam", password: "hunter2" }],
  });
  const employeeId = await t.run(async (ctx) =>
    ctx.db.insert("employees", {
      employeeCode: "E100",
      firstName: "Jordan",
      lastName: "Lee",
      active: true,
    }),
  );
  return { adminId: adminId as Id<"admins">, employeeId };
}

test("create rejects bad dates and duplicate dates", async () => {
  const t = convexTest(schema, modules);
  const { adminId } = await seed(t);
  await expect(
    t.mutation(api.huddles.create, { adminId, date: "July 20" }),
  ).rejects.toThrow("YYYY-MM-DD");
  await t.mutation(api.huddles.create, { adminId, date: "2026-07-20" });
  await expect(
    t.mutation(api.huddles.create, { adminId, date: "2026-07-20" }),
  ).rejects.toThrow("already exists");
});

test("drafts are invisible to the employee/TV read path until published", async () => {
  const t = convexTest(schema, modules);
  const { adminId } = await seed(t);
  const { huddleId } = await t.mutation(api.huddles.create, {
    adminId,
    date: "2026-07-20",
    icebreakerQuestion: "Desert island picks?",
  });
  expect(await t.query(api.huddles.getForDate, { date: "2026-07-20" })).toBeNull();
  expect(await t.query(api.huddles.get, { huddleId })).toBeNull();

  await t.mutation(api.huddles.setStatus, { adminId, huddleId, status: "published" });
  const h = await t.query(api.huddles.getForDate, { date: "2026-07-20" });
  expect(h?.icebreakerQuestion).toBe("Desert island picks?");
  expect(await t.query(api.huddles.get, { huddleId })).not.toBeNull();
});

test("listPublished hides drafts and future dates (advance scheduling stays secret)", async () => {
  const t = convexTest(schema, modules);
  const { adminId } = await seed(t);
  for (const [date, status] of [
    ["2026-07-18", "published"],
    ["2026-07-19", "draft"],
    ["2026-07-20", "published"],
    ["2026-07-21", "published"], // tomorrow — scheduled ahead
  ] as const) {
    const { huddleId } = await t.mutation(api.huddles.create, { adminId, date });
    if (status === "published") {
      await t.mutation(api.huddles.setStatus, { adminId, huddleId, status });
    }
  }
  const list = await t.query(api.huddles.listPublished, { until: "2026-07-20" });
  expect(list.map((h) => h.date)).toEqual(["2026-07-20", "2026-07-18"]);
});

test("update patches only the provided sections; training:null removes it", async () => {
  const t = convexTest(schema, modules);
  const { adminId } = await seed(t);
  const { huddleId } = await t.mutation(api.huddles.create, { adminId, date: "2026-07-20" });
  await t.mutation(api.huddles.update, {
    adminId,
    huddleId,
    patch: {
      icebreakerQuestion: "Best concert you've been to?",
      numbers: { recapNotes: "Solid Saturday.", kpis: [{ label: "Sales", yesterday: "$12.4k", goal: "$14k" }] },
      training: { kind: "kahoot", title: "Product trivia", groups: [] },
    },
  });
  await t.mutation(api.huddles.update, {
    adminId,
    huddleId,
    patch: { announcements: [{ title: "Park behind the mall Saturday", tag: "ops" }] },
  });
  let h = await t.run(async (ctx) => ctx.db.get(huddleId));
  expect(h?.icebreakerQuestion).toBe("Best concert you've been to?"); // untouched by 2nd patch
  expect(h?.numbers.kpis).toHaveLength(1);
  expect(h?.training?.title).toBe("Product trivia");
  expect(h?.announcements[0].tag).toBe("ops");

  await t.mutation(api.huddles.update, { adminId, huddleId, patch: { training: null } });
  h = await t.run(async (ctx) => ctx.db.get(huddleId));
  expect(h?.training).toBeUndefined();
});

test("manager mutations and listAll reject a bogus adminId", async () => {
  const t = convexTest(schema, modules);
  const { adminId } = await seed(t);
  const { huddleId } = await t.mutation(api.huddles.create, { adminId, date: "2026-07-20" });
  await t.run(async (ctx) => ctx.db.delete(adminId));
  await expect(t.mutation(api.huddles.create, { adminId, date: "2026-07-21" })).rejects.toThrow("Admin not found.");
  await expect(
    t.mutation(api.huddles.setStatus, { adminId, huddleId, status: "published" }),
  ).rejects.toThrow("Admin not found.");
  await expect(t.query(api.huddles.listAll, { adminId })).rejects.toThrow("Manager not found.");
});

test("setLiveSection drives the TV and null returns to the agenda", async () => {
  const t = convexTest(schema, modules);
  const { adminId } = await seed(t);
  const { huddleId } = await t.mutation(api.huddles.create, { adminId, date: "2026-07-20" });
  await t.mutation(api.huddles.setStatus, { adminId, huddleId, status: "published" });
  await t.mutation(api.huddles.setLiveSection, { adminId, huddleId, section: "icebreaker" });
  let h = await t.query(api.huddles.getForDate, { date: "2026-07-20" });
  expect(h?.liveSection).toBe("icebreaker");
  await t.mutation(api.huddles.setLiveSection, { adminId, huddleId, section: null });
  h = await t.query(api.huddles.getForDate, { date: "2026-07-20" });
  expect(h?.liveSection).toBeUndefined();
});

test("icebreaker answers upsert one row per employee and list with short names", async () => {
  const t = convexTest(schema, modules);
  const { adminId, employeeId } = await seed(t);
  const { huddleId } = await t.mutation(api.huddles.create, {
    adminId,
    date: "2026-07-20",
    icebreakerQuestion: "Desert island picks?",
  });
  // Draft: employees can't answer yet.
  await expect(
    t.mutation(api.huddles.submitIcebreakerAnswer, { employeeId, huddleId, answer: "A machete" }),
  ).rejects.toThrow("Huddle not found.");

  await t.mutation(api.huddles.setStatus, { adminId, huddleId, status: "published" });
  await t.mutation(api.huddles.submitIcebreakerAnswer, { employeeId, huddleId, answer: "A machete" });
  await t.mutation(api.huddles.submitIcebreakerAnswer, { employeeId, huddleId, answer: "A machete, sunscreen, my dog" });
  const answers = await t.query(api.huddles.listIcebreakerAnswers, { huddleId });
  expect(answers).toHaveLength(1); // second submit replaced, not duplicated
  expect(answers[0]).toMatchObject({ name: "Jordan L.", answer: "A machete, sunscreen, my dog" });

  await expect(
    t.mutation(api.huddles.submitIcebreakerAnswer, { employeeId, huddleId, answer: "   " }),
  ).rejects.toThrow("empty");
  await expect(
    t.mutation(api.huddles.submitIcebreakerAnswer, { employeeId, huddleId, answer: "x".repeat(281) }),
  ).rejects.toThrow("280");
});

test("employee shout-outs append with the sender's first name", async () => {
  const t = convexTest(schema, modules);
  const { adminId, employeeId } = await seed(t);
  const { huddleId } = await t.mutation(api.huddles.create, { adminId, date: "2026-07-20" });
  await t.mutation(api.huddles.setStatus, { adminId, huddleId, status: "published" });
  await t.mutation(api.huddles.addRecognition, {
    employeeId,
    huddleId,
    to: "Sam",
    message: "Covered my closing shift last minute!",
  });
  const h = await t.query(api.huddles.getForDate, { date: "2026-07-20" });
  expect(h?.recognitions).toEqual([
    { to: "Sam", from: "Jordan", message: "Covered my closing shift last minute!" },
  ]);
});

test("remove deletes the huddle and its icebreaker answers", async () => {
  const t = convexTest(schema, modules);
  const { adminId, employeeId } = await seed(t);
  const { huddleId } = await t.mutation(api.huddles.create, { adminId, date: "2026-07-20" });
  await t.mutation(api.huddles.setStatus, { adminId, huddleId, status: "published" });
  await t.mutation(api.huddles.submitIcebreakerAnswer, { employeeId, huddleId, answer: "A machete" });
  await t.mutation(api.huddles.remove, { adminId, huddleId });
  const rows = await t.run(async (ctx) => ctx.db.query("icebreakerAnswers").collect());
  expect(rows).toHaveLength(0);
});
