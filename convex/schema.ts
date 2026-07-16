import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  sectionIdValidator,
  numbersValidator,
  announcementValidator,
  trainingValidator,
  assignmentValidator,
} from "./lib/huddle";

export default defineSchema({
  // Store roster. Managers add rows (employeeCode = the badge/employee ID the
  // person types to sign in); pinHash stays unset until the employee claims
  // their ID by choosing a PIN on first sign-in.
  employees: defineTable({
    employeeCode: v.string(),
    firstName: v.string(),
    lastName: v.string(),
    pinHash: v.optional(v.string()), // ADR 0005 encoded hash; unset = unclaimed
    active: v.boolean(),
    pinResetRequestedAt: v.optional(v.number()),
    mustChangePin: v.optional(v.boolean()),
  }).index("by_code", ["employeeCode"]),

  // One document per daily huddle. Sections are embedded — they're edited as
  // a unit from the manager dashboard and read as a unit everywhere else.
  // `liveSection` is what the break-room TV is showing right now.
  // Shout-outs live in their own table (approval queue + claps).
  huddles: defineTable({
    date: v.string(), // YYYY-MM-DD, store-local
    status: v.union(v.literal("draft"), v.literal("published")),
    liveSection: v.optional(sectionIdValidator),
    icebreakerQuestion: v.optional(v.string()),
    numbers: numbersValidator,
    announcements: v.array(announcementValidator),
    training: v.optional(trainingValidator),
    assignments: v.array(assignmentValidator),
  }).index("by_date", ["date"]),

  // Icebreaker answers live outside the huddle doc: they're written by many
  // employees concurrently during the huddle and stream onto the TV.
  icebreakerAnswers: defineTable({
    huddleId: v.id("huddles"),
    employeeId: v.id("employees"),
    answer: v.string(),
  })
    .index("by_huddle", ["huddleId"])
    .index("by_huddle_employee", ["huddleId", "employeeId"]),

  // HUMANS BEING GREAT: peer shout-outs go through a manager approval queue
  // (The Board design: "manager-approved shoutouts"). Claps are one per
  // teammate per shout-out.
  shoutouts: defineTable({
    to: v.string(),
    from: v.string(), // display name; "Dana (manager)" style for manager posts
    fromEmployeeId: v.optional(v.id("employees")),
    message: v.string(),
    award: v.optional(v.string()), // "⭐ team player" badge text
    status: v.union(v.literal("pending"), v.literal("approved")),
    date: v.string(), // YYYY-MM-DD submitted, store-local
    claps: v.number(),
    clappedBy: v.array(v.id("employees")),
  }).index("by_status", ["status"]),

  // HUDDLE TRIVIA: our own format (never a colored-shape grid). One live
  // session at a time; the manager drives question → reveal → next while
  // phones lock in answers and the big screen shows the suspense tally.
  triviaSessions: defineTable({
    date: v.string(),
    status: v.union(v.literal("question"), v.literal("revealed"), v.literal("done")),
    questionIndex: v.number(),
    questions: v.array(
      v.object({
        prompt: v.string(),
        options: v.array(v.string()), // 2–4, shown as A/B/C/D
        correctIndex: v.number(),
      }),
    ),
    startedAt: v.number(),
  }).index("by_status", ["status"]),

  triviaAnswers: defineTable({
    sessionId: v.id("triviaSessions"),
    questionIndex: v.number(),
    employeeId: v.id("employees"),
    optionIndex: v.number(),
    at: v.number(),
  })
    .index("by_session", ["sessionId"])
    .index("by_session_employee", ["sessionId", "employeeId"]),

  // Managers (unchanged shape from the bracket era — the auth model carries
  // over: username + password, bearer adminId in localStorage).
  admins: defineTable({
    username: v.string(),
    displayName: v.string(),
    passwordHash: v.string(),
  }).index("by_username", ["username"]),

  adminActivity: defineTable({
    actorAdminId: v.id("admins"),
    action: v.string(),
    target: v.optional(v.string()),
    at: v.number(),
  }).index("by_at", ["at"]),
});
