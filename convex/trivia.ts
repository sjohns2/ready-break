// HUDDLE TRIVIA — our own format (design decision: NOT Kahoot-style, never a
// colored-shape grid). The full question is readable on the phone with a
// stacked A/B/C/D list; the big screen builds suspense with a neutral tally,
// then the manager hits REVEAL. Streaks earn bragging rights.
//
// One live session at a time. Lifecycle per question:
//   status "question"  → phones can lock in answers (one per employee, final)
//   status "revealed"  → correct answer is public, phones show hit/miss
//   NEXT Q → questionIndex+1, back to "question" (or "done" after the last)

import { mutation, query, type QueryCtx } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { assertAdmin, appendActivity } from "./lib/admin";
import { HUDDLE_DATE_RE } from "./lib/huddle";

const MAX_QUESTIONS = 20;
const MAX_OPTIONS = 4;

async function getActive(ctx: QueryCtx) {
  const live = await ctx.db
    .query("triviaSessions")
    .withIndex("by_status", (q) => q.eq("status", "question"))
    .collect();
  const revealed = await ctx.db
    .query("triviaSessions")
    .withIndex("by_status", (q) => q.eq("status", "revealed"))
    .collect();
  const all = [...live, ...revealed].sort((a, b) => b.startedAt - a.startedAt);
  return all[0] ?? null;
}

/** Launch a session (ends any session already running). */
export const launch = mutation({
  args: {
    adminId: v.id("admins"),
    date: v.string(),
    questions: v.array(
      v.object({
        prompt: v.string(),
        options: v.array(v.string()),
        correctIndex: v.number(),
      }),
    ),
  },
  handler: async (ctx, { adminId, date, questions }) => {
    await assertAdmin(ctx, adminId);
    if (!HUDDLE_DATE_RE.test(date)) throw new ConvexError("Date must be YYYY-MM-DD.");
    if (questions.length === 0) throw new ConvexError("Add at least one question.");
    if (questions.length > MAX_QUESTIONS) throw new ConvexError(`Max ${MAX_QUESTIONS} questions.`);
    for (const q of questions) {
      const options = q.options.map((o) => o.trim()).filter(Boolean);
      if (!q.prompt.trim()) throw new ConvexError("Every question needs a prompt.");
      if (options.length < 2 || options.length > MAX_OPTIONS) {
        throw new ConvexError("Each question needs 2–4 answer options.");
      }
      if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= options.length) {
        throw new ConvexError("Each question needs its correct option marked.");
      }
    }
    // One live session at a time.
    const active = await getActive(ctx);
    if (active) await ctx.db.patch(active._id, { status: "done" });

    const sessionId = await ctx.db.insert("triviaSessions", {
      date,
      status: "question",
      questionIndex: 0,
      questions: questions.map((q) => ({
        prompt: q.prompt.trim(),
        options: q.options.map((o) => o.trim()).filter(Boolean),
        correctIndex: q.correctIndex,
      })),
      startedAt: Date.now(),
    });
    await appendActivity(ctx, adminId, "launchTrivia", `${questions.length} questions`);
    return { sessionId };
  },
});

/** REVEAL ✨ — the big screen fills the correct bar; phones learn their fate. */
export const reveal = mutation({
  args: { adminId: v.id("admins"), sessionId: v.id("triviaSessions") },
  handler: async (ctx, { adminId, sessionId }) => {
    await assertAdmin(ctx, adminId);
    const s = await ctx.db.get(sessionId);
    if (!s || s.status !== "question") throw new ConvexError("No question to reveal.");
    await ctx.db.patch(sessionId, { status: "revealed" });
    return "ok";
  },
});

/** NEXT Q → — advance, or finish after the last question. */
export const next = mutation({
  args: { adminId: v.id("admins"), sessionId: v.id("triviaSessions") },
  handler: async (ctx, { adminId, sessionId }) => {
    await assertAdmin(ctx, adminId);
    const s = await ctx.db.get(sessionId);
    if (!s || s.status !== "revealed") throw new ConvexError("Reveal the answer first.");
    if (s.questionIndex + 1 >= s.questions.length) {
      await ctx.db.patch(sessionId, { status: "done" });
      await appendActivity(ctx, adminId, "finishTrivia", s.date);
      return { done: true };
    }
    await ctx.db.patch(sessionId, { status: "question", questionIndex: s.questionIndex + 1 });
    return { done: false };
  },
});

/** End the session early. */
export const end = mutation({
  args: { adminId: v.id("admins"), sessionId: v.id("triviaSessions") },
  handler: async (ctx, { adminId, sessionId }) => {
    await assertAdmin(ctx, adminId);
    const s = await ctx.db.get(sessionId);
    if (!s) throw new ConvexError("Session not found.");
    await ctx.db.patch(sessionId, { status: "done" });
    return "ok";
  },
});

/** Phone: lock in an answer. One per employee per question — no take-backs. */
export const answer = mutation({
  args: {
    employeeId: v.id("employees"),
    sessionId: v.id("triviaSessions"),
    optionIndex: v.number(),
  },
  handler: async (ctx, { employeeId, sessionId, optionIndex }) => {
    const e = await ctx.db.get(employeeId);
    if (!e || !e.active) throw new ConvexError("Employee not found.");
    const s = await ctx.db.get(sessionId);
    if (!s || s.status !== "question") throw new ConvexError("This question is closed.");
    const q = s.questions[s.questionIndex];
    if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= q.options.length) {
      throw new ConvexError("Pick one of the options.");
    }
    const mine = await ctx.db
      .query("triviaAnswers")
      .withIndex("by_session_employee", (idx) =>
        idx.eq("sessionId", sessionId).eq("employeeId", employeeId),
      )
      .collect();
    if (mine.some((a) => a.questionIndex === s.questionIndex)) {
      throw new ConvexError("Locked in — no take-backs 😄");
    }
    await ctx.db.insert("triviaAnswers", {
      sessionId,
      questionIndex: s.questionIndex,
      employeeId,
      optionIndex,
      at: Date.now(),
    });
    return "ok";
  },
});

/**
 * The live session, shaped for phones and the big screen. correctIndex is
 * only exposed once the current question is revealed — no peeking. Includes
 * the per-option tally for the current question and each answerer's name
 * arrival order is not exposed (suspense stays neutral).
 */
export const live = query({
  args: {},
  handler: async (ctx) => {
    const s = await getActive(ctx);
    if (!s) return null;
    const q = s.questions[s.questionIndex];
    const answers = await ctx.db
      .query("triviaAnswers")
      .withIndex("by_session", (idx) => idx.eq("sessionId", s._id))
      .collect();
    const current = answers.filter((a) => a.questionIndex === s.questionIndex);
    const tally = q.options.map(
      (_, i) => current.filter((a) => a.optionIndex === i).length,
    );
    return {
      sessionId: s._id,
      status: s.status as "question" | "revealed",
      questionIndex: s.questionIndex,
      questionCount: s.questions.length,
      prompt: q.prompt,
      options: q.options,
      correctIndex: s.status === "revealed" ? q.correctIndex : null,
      tally,
      answersIn: current.length,
    };
  },
});

/** My lock-in + streak for the live session (phone-side state). */
export const myProgress = query({
  args: { sessionId: v.id("triviaSessions"), employeeId: v.optional(v.id("employees")) },
  handler: async (ctx, { sessionId, employeeId }) => {
    if (!employeeId) return null;
    const s = await ctx.db.get(sessionId);
    if (!s) return null;
    const mine = await ctx.db
      .query("triviaAnswers")
      .withIndex("by_session_employee", (idx) =>
        idx.eq("sessionId", sessionId).eq("employeeId", employeeId),
      )
      .collect();
    const byQuestion = new Map(mine.map((a) => [a.questionIndex, a.optionIndex]));
    // Streak = consecutive correct answers ending at the newest REVEALED
    // question (the in-flight question can't count until it's revealed).
    const lastScored = s.status === "question" ? s.questionIndex - 1 : s.questionIndex;
    let streak = 0;
    for (let i = lastScored; i >= 0; i--) {
      if (byQuestion.get(i) === s.questions[i].correctIndex) streak++;
      else break;
    }
    return {
      myAnswer: byQuestion.get(s.questionIndex) ?? null,
      streak,
    };
  },
});

/** Post-game bragging rights: correct counts + best streaks, best first. */
export const summary = query({
  args: { sessionId: v.id("triviaSessions") },
  handler: async (ctx, { sessionId }) => {
    const s = await ctx.db.get(sessionId);
    if (!s || s.status !== "done") return null;
    const answers = await ctx.db
      .query("triviaAnswers")
      .withIndex("by_session", (idx) => idx.eq("sessionId", sessionId))
      .collect();
    const byEmployee = new Map<string, Map<number, number>>();
    for (const a of answers) {
      const m = byEmployee.get(a.employeeId) ?? new Map<number, number>();
      m.set(a.questionIndex, a.optionIndex);
      byEmployee.set(a.employeeId, m);
    }
    const rows = [];
    for (const [employeeId, picks] of byEmployee) {
      const e = await ctx.db.get(employeeId as Parameters<typeof ctx.db.get>[0]);
      let correct = 0;
      let best = 0;
      let run = 0;
      s.questions.forEach((q, i) => {
        if (picks.get(i) === q.correctIndex) {
          correct++;
          run++;
          best = Math.max(best, run);
        } else {
          run = 0;
        }
      });
      const emp = e as { firstName?: string; lastName?: string } | null;
      rows.push({
        name: emp ? `${emp.firstName} ${(emp.lastName ?? "").charAt(0)}.`.trim() : "Someone",
        correct,
        bestStreak: best,
      });
    }
    return {
      questionCount: s.questions.length,
      players: rows.sort((a, b) => b.correct - a.correct || b.bestStreak - a.bestStreak),
    };
  },
});
