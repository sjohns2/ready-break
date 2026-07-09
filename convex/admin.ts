import { mutation, query } from "./_generated/server";
import { ConvexError, v, type GenericId } from "convex/values";
import { SLOTS, slotById, feederSlots } from "./lib/bracket";
import { assertAdmin, assertAdminWithPassword, appendActivity } from "./lib/admin";
import { hashPin, verifyPin } from "./lib/crypto";
import { generateTempPin } from "./lib/pin";

// =====================================================================
// Auth surface — Phase 03 (ADR 0006, ADR 0001)
// =====================================================================

// Username + password → { adminId, displayName }.
// Returns the admin's _id; the client persists it in `localStorage.adminId`
// and re-sends it on every subsequent admin.* mutation.
export const login = mutation({
  args: { username: v.string(), password: v.string() },
  handler: async (ctx, { username, password }) => {
    const a = await ctx.db
      .query("admins")
      .withIndex("by_username", (q) => q.eq("username", username.trim()))
      .unique();
    if (!a) throw new ConvexError("Admin not found.");
    const ok = await verifyPin(password, a.passwordHash);
    if (!ok) throw new ConvexError("Wrong password.");
    return { adminId: a._id, displayName: a.displayName };
  },
});

// Lightweight session check used by the /admin page to decide whether the
// stored adminId is still valid (admin row not deleted).
export const verifySession = query({
  args: { adminId: v.id("admins") },
  handler: async (ctx, { adminId }) => {
    const row = await ctx.db.get(adminId);
    return !!row;
  },
});

// First-run detection: returns whether the admins table has been seeded.
// Phase 02's `access.isSeeded` also returns `adminsSeeded`; this admin-layer
// query exists so the admin page can be functional in isolation (without
// leaning on Phase 02's `access.*` exports).
export const isSeeded = query({
  args: {},
  handler: async (ctx) => {
    const first = await ctx.db.query("admins").take(1);
    return { adminsSeeded: first.length > 0 };
  },
});

// =====================================================================
// Authored mutations — every existing one re-authored to take `adminId`
// =====================================================================

// Seed any slot's teams (works for both R32 and R16).
export const seedTeams = mutation({
  args: {
    adminId: v.id("admins"),
    matchups: v.array(v.object({ slot: v.string(), teamA: v.string(), teamB: v.string() })),
  },
  handler: async (ctx, { adminId, matchups }) => {
    await assertAdmin(ctx, adminId);
    for (const m of matchups) {
      const row = await ctx.db
        .query("results")
        .withIndex("by_slot", (q) => q.eq("slot", m.slot))
        .unique();
      if (row) await ctx.db.patch(row._id, { teamA: m.teamA, teamB: m.teamB });
    }
    await appendActivity(ctx, adminId, "seedTeams", matchups.length.toString());
    return "ok";
  },
});

// Record an actual result. Auto-advances winners from R16 → QF → SF → F.
// R32 results do NOT auto-advance (admin seeds R16 manually).
// For SF results, the LOSER is also auto-advanced into BM (ADR 0009): the
// SF-1 loser lands in BM.teamA, SF-2 loser into BM.teamB.
export const setResult = mutation({
  args: {
    adminId: v.id("admins"),
    slot: v.string(),
    winner: v.string(),
    result: v.union(v.literal("FT"), v.literal("AET"), v.literal("PK")),
    winnerGoals: v.number(),
    loserGoals: v.number(),
    pkWinner: v.optional(v.number()),
    pkLoser: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await assertAdmin(ctx, args.adminId);
    const row = await ctx.db
      .query("results")
      .withIndex("by_slot", (q) => q.eq("slot", args.slot))
      .unique();
    if (!row) throw new ConvexError("Unknown slot.");
    const slot = slotById(args.slot);
    if (!slot) throw new ConvexError("Unknown slot id.");

    // Derive the losing team from the row's teamA/teamB. Both must be set by
    // the time the SF result is recorded (the admin seeded them earlier).
    let loserTeam: string | undefined;
    if (row.teamA && row.teamB) {
      if (args.winner === row.teamA) loserTeam = row.teamB;
      else if (args.winner === row.teamB) loserTeam = row.teamA;
    }

    await ctx.db.patch(row._id, {
      winner: args.winner,
      result: args.result,
      winnerGoals: args.winnerGoals,
      loserGoals: args.loserGoals,
      pkWinner: args.pkWinner,
      pkLoser: args.pkLoser,
    });

    // Winner → feeds (existing).
    if (slot.feeds) {
      const feeders = feederSlots(slot.feeds);
      const next = await ctx.db
        .query("results")
        .withIndex("by_slot", (q) => q.eq("slot", slot.feeds!))
        .unique();
      if (next && feeders) {
        if (feeders[0] === args.slot) await ctx.db.patch(next._id, { teamA: args.winner });
        else if (feeders[1] === args.slot) await ctx.db.patch(next._id, { teamB: args.winner });
      }
    }

    // Loser → loserFeeds (Phase 04 / ADR 0009). Currently only SF slots feed BM via loserFeeds.
    if (slot.loserFeeds && loserTeam) {
      const losersFeedSlot = slot.loserFeeds;
      const feeders = feederSlots(losersFeedSlot); // [SF-1, SF-2]
      const bm = await ctx.db
        .query("results")
        .withIndex("by_slot", (q) => q.eq("slot", losersFeedSlot))
        .unique();
      if (bm && feeders) {
        if (feeders[0] === args.slot) await ctx.db.patch(bm._id, { teamA: loserTeam });
        else if (feeders[1] === args.slot) await ctx.db.patch(bm._id, { teamB: loserTeam });
      }
    }

    await appendActivity(ctx, args.adminId, "setResult", args.slot);
    return "ok";
  },
});

// Undo a recorded result (bad entry, or clearing test data). Wipes the
// result fields and un-advances whatever this slot fed downstream: the fed
// slot's teamA/teamB position (and the BM position for SF slots) is blanked
// unconditionally — those positions are only ever populated by advancement.
// One level only: if the downstream slot ALSO has a recorded result, clear
// that slot first (the UI surfaces each match individually).
// `clearTeams` additionally blanks this slot's own teamA/teamB — for slots
// whose teams were themselves wrong (e.g. seeded test data).
export const clearResult = mutation({
  args: {
    adminId: v.id("admins"),
    slot: v.string(),
    clearTeams: v.optional(v.boolean()),
  },
  handler: async (ctx, { adminId, slot, clearTeams }) => {
    await assertAdmin(ctx, adminId);
    const row = await ctx.db
      .query("results")
      .withIndex("by_slot", (q) => q.eq("slot", slot))
      .unique();
    if (!row) throw new ConvexError("Unknown slot.");
    const def = slotById(slot);
    if (!def) throw new ConvexError("Unknown slot id.");

    // Un-advance only if a result had actually been recorded — otherwise the
    // downstream positions belong to the other feeder (or are already empty).
    if (row.winner) {
      for (const feed of [def.feeds, def.loserFeeds]) {
        if (!feed) continue;
        const feeders = feederSlots(feed);
        const next = await ctx.db
          .query("results")
          .withIndex("by_slot", (q) => q.eq("slot", feed))
          .unique();
        if (!next || !feeders) continue;
        if (feeders[0] === slot) await ctx.db.patch(next._id, { teamA: undefined });
        else if (feeders[1] === slot) await ctx.db.patch(next._id, { teamB: undefined });
      }
    }

    await ctx.db.patch(row._id, {
      winner: undefined,
      result: undefined,
      winnerGoals: undefined,
      loserGoals: undefined,
      pkWinner: undefined,
      pkLoser: undefined,
      ...(clearTeams ? { teamA: undefined, teamB: undefined } : {}),
    });

    await appendActivity(ctx, adminId, "clearResult", slot);
    return "ok";
  },
});

// Unified lock-control mutation. mode === "manual" toggles the boolean.
// mode === "auto" sets the timestamp (or clears it with null).
export const setLock = mutation({
  args: {
    adminId: v.id("admins"),
    round: v.union(v.literal("R32"), v.literal("R16")),
    mode: v.union(v.literal("manual"), v.literal("auto")),
    value: v.optional(v.union(v.boolean(), v.number())),
  },
  handler: async (ctx, { adminId, round, mode, value }) => {
    await assertAdmin(ctx, adminId);
    const s = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    if (!s) throw new ConvexError("Not set up.");
    if (round === "R32") {
      if (mode === "manual") {
        if (typeof value !== "boolean") throw new ConvexError("Manual lock requires boolean value.");
        await ctx.db.patch(s._id, { r32Locked: value });
      } else {
        await ctx.db.patch(s._id, { r32LockAt: typeof value === "number" ? value : undefined });
      }
    } else {
      if (mode === "manual") {
        if (typeof value !== "boolean") throw new ConvexError("Manual lock requires boolean value.");
        await ctx.db.patch(s._id, { r16Locked: value });
      } else {
        await ctx.db.patch(s._id, { r16LockAt: typeof value === "number" ? value : undefined });
      }
    }
    await appendActivity(ctx, adminId, "setLock", `${round}:${mode}`);
    return "ok";
  },
});

// Replaces the old `newAdminCode` arm. Admin passwords now live in the
// `admins` table and are rotated via `resetAdminPassword` (which re-prompts
// for the caller's password).
export const updateCodes = mutation({
  args: { adminId: v.id("admins"), accessCode: v.optional(v.string()) },
  handler: async (ctx, { adminId, accessCode }) => {
    await assertAdmin(ctx, adminId);
    const s = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    if (!s) throw new ConvexError("Not set up.");
    if (accessCode) await ctx.db.patch(s._id, { accessCode });
    await appendActivity(ctx, adminId, "updateCodes");
    return "ok";
  },
});

export const allResults = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("results").collect();
    const order = new Map(SLOTS.map((s, i) => [s.id, i]));
    return rows.sort((a, b) => (order.get(a.slot)! - order.get(b.slot)!));
  },
});

// =====================================================================
// Destructive ops with password re-prompt (ADR 0006)
// =====================================================================

// Admin issues a system-generated temp PIN for a contestant (2026-07
// PIN-reset spec). Re-prompts the admin's password (ADR 0006). The temp PIN
// is returned ONCE in plaintext for the admin to relay; storage stays
// hash-only. Sets mustChangePin so the join page forces a new PIN before the
// session persists, and clears any pending forgot-PIN request.
export const resetPlayerPin = mutation({
  args: {
    adminId: v.id("admins"),
    password: v.string(),
    contestantId: v.id("contestants"),
  },
  handler: async (ctx, { adminId, password, contestantId }) => {
    await assertAdminWithPassword(ctx, adminId, password, verifyPin);
    const c = await ctx.db.get(contestantId);
    if (!c) throw new ConvexError("Contestant not found.");
    const tempPin = generateTempPin();
    const pinHash = await hashPin(tempPin);
    await ctx.db.patch(contestantId, {
      pinHash,
      mustChangePin: true,
      pinResetRequestedAt: undefined,
    });
    await appendActivity(ctx, adminId, "resetPlayerPin", `${c.firstName} ${c.lastName}`);
    return { tempPin };
  },
});

// Admin rotates their own (or another admin's) password. Re-prompts the
// caller's CURRENT password.
export const resetAdminPassword = mutation({
  args: {
    adminId: v.id("admins"),
    password: v.string(),
    targetAdminId: v.id("admins"),
    newPassword: v.string(),
  },
  handler: async (ctx, { adminId, password, targetAdminId, newPassword }) => {
    await assertAdminWithPassword(ctx, adminId, password, verifyPin);
    const passwordHash = await hashPin(newPassword);
    await ctx.db.patch(targetAdminId, { passwordHash });
    await appendActivity(ctx, adminId, "resetAdminPassword", `admins:${targetAdminId}`);
    return "ok";
  },
});

// =====================================================================
// Access-code rotation (admin-only; not destructive — no password re-prompt)
// =====================================================================

export const rotateAccessCode = mutation({
  args: { adminId: v.id("admins"), newCode: v.string() },
  handler: async (ctx, { adminId, newCode }) => {
    await assertAdmin(ctx, adminId);
    const s = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    if (!s) throw new ConvexError("Not set up.");
    await ctx.db.patch(s._id, { accessCode: newCode.trim() });
    await appendActivity(ctx, adminId, "rotateAccessCode");
    return "ok";
  },
});

// =====================================================================
// Recent activity feed (ADR 0001)
// =====================================================================

export const getRecentActivity = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit = 25 }) => {
    return await ctx.db
      .query("adminActivity")
      .withIndex("by_at")
      .order("desc")
      .take(limit);
  },
});

// =====================================================================
// PIN-reset queue (2026-07 spec)
// =====================================================================

// Open forgot-PIN requests, oldest first. Friends-pool scale: a full table
// scan is fine, no index needed. Inline admin check — `assertAdmin` is typed
// for mutation ctx.
export const pendingPinResets = query({
  args: { adminId: v.id("admins") },
  handler: async (ctx, { adminId }) => {
    const admin = await ctx.db.get(adminId);
    if (!admin) throw new ConvexError("Admin not found.");
    const all = await ctx.db.query("contestants").collect();
    return all
      .filter((c) => c.pinResetRequestedAt != null)
      .sort((a, b) => (a.pinResetRequestedAt ?? 0) - (b.pinResetRequestedAt ?? 0))
      .map((c) => ({
        contestantId: c._id,
        firstName: c.firstName,
        lastName: c.lastName,
        requestedAt: c.pinResetRequestedAt ?? 0,
      }));
  },
});

// Name-sorted contestant list for the manual-reset picker (walk-up resets
// with no pending request).
export const listContestants = query({
  args: { adminId: v.id("admins") },
  handler: async (ctx, { adminId }) => {
    const admin = await ctx.db.get(adminId);
    if (!admin) throw new ConvexError("Admin not found.");
    const all = await ctx.db.query("contestants").collect();
    return all
      .map((c) => ({
        contestantId: c._id,
        firstName: c.firstName,
        lastName: c.lastName,
      }))
      .sort((a, b) =>
        `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`),
      );
  },
});

// =====================================================================
// Internal — narrow `Id<"admins">` helper for tests' stale-id casts.
// Re-exported via `api.admin.__cast` for type-only casts (not exposed in UI).
// =====================================================================
// eslint-disable-next-line @typescript-eslint/no-unused-vars
type _AdminIdAlias = GenericId<"admins">;