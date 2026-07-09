import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { modeValidator, resultValidator } from "./lib/validators";

export default defineSchema({
  contestants: defineTable({
    firstName: v.string(),
    lastName: v.string(),
    pinHash: v.string(), // ADR 0005 encoded hash
    submitted: v.boolean(),
    // PIN-reset flow (2026-07 spec): timestamp of an open "forgot PIN" request,
    // and the forced-change flag set when an admin issues a temp PIN.
    pinResetRequestedAt: v.optional(v.number()),
    mustChangePin: v.optional(v.boolean()),
  }).index("by_name", ["firstName", "lastName"]),

  picks: defineTable({
    contestantId: v.id("contestants"),
    slot: v.string(),
    winner: v.string(),
    mode: modeValidator,
    result: v.optional(resultValidator),
    winnerGoals: v.optional(v.number()),
    loserGoals: v.optional(v.number()),
    pkWinner: v.optional(v.number()),
    pkLoser: v.optional(v.number()),
  })
    .index("by_contestant", ["contestantId"])
    .index("by_contestant_slot", ["contestantId", "slot"]),

  results: defineTable({
    slot: v.string(),
    teamA: v.optional(v.string()),
    teamB: v.optional(v.string()),
    winner: v.optional(v.string()),
    result: v.optional(resultValidator),
    winnerGoals: v.optional(v.number()),
    loserGoals: v.optional(v.number()),
    pkWinner: v.optional(v.number()),
    pkLoser: v.optional(v.number()),
  }).index("by_slot", ["slot"]),

  settings: defineTable({
    key: v.string(),
    r32LockAt: v.optional(v.number()),
    r32Locked: v.optional(v.boolean()),
    r16LockAt: v.optional(v.number()),
    r16Locked: v.optional(v.boolean()),
    accessCode: v.string(),
  }).index("by_key", ["key"]),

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
