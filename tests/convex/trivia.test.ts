// HUDDLE TRIVIA: lock in → suspense tally → reveal → next, plus streaks and
// the no-peeking rule (correctIndex hidden until reveal).
import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import schema from "../../convex/schema";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

const modules = import.meta.glob("../../convex/**/*.ts");

const QUESTIONS = [
  { prompt: "Which country hosted the first World Cup?", options: ["Brazil", "Uruguay", "Italy", "France"], correctIndex: 1 },
  { prompt: "What year did the store open?", options: ["2009", "2011"], correctIndex: 1 },
];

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
  return { adminId: adminId as Id<"admins">, employeeId };
}

test("launch validates questions", async () => {
  const t = convexTest(schema, modules);
  const { adminId } = await seed(t);
  await expect(
    t.mutation(api.trivia.launch, { adminId, date: "2026-07-20", questions: [] }),
  ).rejects.toThrow("at least one");
  await expect(
    t.mutation(api.trivia.launch, {
      adminId,
      date: "2026-07-20",
      questions: [{ prompt: "?", options: ["only one"], correctIndex: 0 }],
    }),
  ).rejects.toThrow("2–4");
  await expect(
    t.mutation(api.trivia.launch, {
      adminId,
      date: "2026-07-20",
      questions: [{ prompt: "?", options: ["a", "b"], correctIndex: 5 }],
    }),
  ).rejects.toThrow("correct option");
});

test("no peeking: correctIndex is hidden until REVEAL", async () => {
  const t = convexTest(schema, modules);
  const { adminId } = await seed(t);
  const { sessionId } = await t.mutation(api.trivia.launch, { adminId, date: "2026-07-20", questions: QUESTIONS });
  let live = await t.query(api.trivia.live, {});
  expect(live?.correctIndex).toBeNull();
  expect(live?.prompt).toBe(QUESTIONS[0].prompt);
  await t.mutation(api.trivia.reveal, { adminId, sessionId });
  live = await t.query(api.trivia.live, {});
  expect(live?.correctIndex).toBe(1);
});

test("answers lock in once, tally updates, closed after reveal", async () => {
  const t = convexTest(schema, modules);
  const { adminId, employeeId } = await seed(t);
  const { sessionId } = await t.mutation(api.trivia.launch, { adminId, date: "2026-07-20", questions: QUESTIONS });

  await t.mutation(api.trivia.answer, { employeeId, sessionId, optionIndex: 1 });
  await expect(
    t.mutation(api.trivia.answer, { employeeId, sessionId, optionIndex: 2 }),
  ).rejects.toThrow("no take-backs");

  const live = await t.query(api.trivia.live, {});
  expect(live?.tally).toEqual([0, 1, 0, 0]);
  expect(live?.answersIn).toBe(1);

  await t.mutation(api.trivia.reveal, { adminId, sessionId });
  await expect(
    t.mutation(api.trivia.answer, { employeeId, sessionId, optionIndex: 0 }),
  ).rejects.toThrow("closed");
});

test("full game: streaks accrue and the summary ranks players", async () => {
  const t = convexTest(schema, modules);
  const { adminId, employeeId } = await seed(t);
  const { sessionId } = await t.mutation(api.trivia.launch, { adminId, date: "2026-07-20", questions: QUESTIONS });

  // Q1: correct.
  await t.mutation(api.trivia.answer, { employeeId, sessionId, optionIndex: 1 });
  await t.mutation(api.trivia.reveal, { adminId, sessionId });
  let progress = await t.query(api.trivia.myProgress, { sessionId, employeeId });
  expect(progress?.streak).toBe(1);

  // Advance; Q2: correct again.
  expect((await t.mutation(api.trivia.next, { adminId, sessionId })).done).toBe(false);
  await t.mutation(api.trivia.answer, { employeeId, sessionId, optionIndex: 1 });
  await t.mutation(api.trivia.reveal, { adminId, sessionId });
  progress = await t.query(api.trivia.myProgress, { sessionId, employeeId });
  expect(progress?.streak).toBe(2);

  // Last question → done; session leaves the live query and summary ranks.
  expect((await t.mutation(api.trivia.next, { adminId, sessionId })).done).toBe(true);
  expect(await t.query(api.trivia.live, {})).toBeNull();
  const summary = await t.query(api.trivia.summary, { sessionId });
  expect(summary?.players).toEqual([{ name: "Jordan L.", correct: 2, bestStreak: 2 }]);
});

test("launching a new game ends the previous one", async () => {
  const t = convexTest(schema, modules);
  const { adminId } = await seed(t);
  const first = await t.mutation(api.trivia.launch, { adminId, date: "2026-07-20", questions: QUESTIONS });
  await t.mutation(api.trivia.launch, { adminId, date: "2026-07-20", questions: QUESTIONS });
  const firstSession = await t.run(async (ctx) => ctx.db.get(first.sessionId));
  expect(firstSession?.status).toBe("done");
  const live = await t.query(api.trivia.live, {});
  expect(live?.sessionId).not.toBe(first.sessionId);
});

test("trivia controls reject bogus admin ids", async () => {
  const t = convexTest(schema, modules);
  const { adminId } = await seed(t);
  const { sessionId } = await t.mutation(api.trivia.launch, { adminId, date: "2026-07-20", questions: QUESTIONS });
  await t.run(async (ctx) => ctx.db.delete(adminId));
  await expect(t.mutation(api.trivia.reveal, { adminId, sessionId })).rejects.toThrow("Admin not found.");
});
