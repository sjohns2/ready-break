// HUMANS BEING GREAT — peer shout-outs with a manager approval queue.
// Employees submit from their phones; nothing shows on the Board until a
// manager approves it. Recognition is quoted verbatim, with attribution.

import { mutation, query } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { assertAdmin, appendActivity } from "./lib/admin";
import { HUDDLE_DATE_RE } from "./lib/huddle";

const MAX_SHOUTOUT_LEN = 280;

/** Employee submits a shout-out → the manager approval queue. */
export const submit = mutation({
  args: {
    employeeId: v.id("employees"),
    to: v.string(),
    message: v.string(),
    date: v.string(), // store-local YYYY-MM-DD from the client
  },
  handler: async (ctx, { employeeId, to, message, date }) => {
    const e = await ctx.db.get(employeeId);
    if (!e || !e.active) throw new ConvexError("Employee not found.");
    if (!HUDDLE_DATE_RE.test(date)) throw new ConvexError("Date must be YYYY-MM-DD.");
    const toTrim = to.trim();
    const msg = message.trim();
    if (!toTrim || !msg) throw new ConvexError("Who are you shouting out, and for what?");
    if (msg.length > MAX_SHOUTOUT_LEN) {
      throw new ConvexError(`Keep it under ${MAX_SHOUTOUT_LEN} characters.`);
    }
    await ctx.db.insert("shoutouts", {
      to: toTrim,
      from: e.firstName,
      fromEmployeeId: employeeId,
      message: msg,
      status: "pending",
      date,
      claps: 0,
      clappedBy: [],
    });
    return "ok";
  },
});

/** Manager posts a shout-out directly — skips the queue (it's their queue). */
export const managerPost = mutation({
  args: {
    adminId: v.id("admins"),
    to: v.string(),
    message: v.string(),
    award: v.optional(v.string()),
    date: v.string(),
  },
  handler: async (ctx, { adminId, to, message, award, date }) => {
    const admin = await assertAdmin(ctx, adminId);
    if (!HUDDLE_DATE_RE.test(date)) throw new ConvexError("Date must be YYYY-MM-DD.");
    const toTrim = to.trim();
    const msg = message.trim();
    if (!toTrim || !msg) throw new ConvexError("Who are you shouting out, and for what?");
    await ctx.db.insert("shoutouts", {
      to: toTrim,
      from: admin.displayName,
      message: msg,
      award: award?.trim() || undefined,
      status: "approved",
      date,
      claps: 0,
      clappedBy: [],
    });
    await appendActivity(ctx, adminId, "postShoutout", toTrim);
    return "ok";
  },
});

/** Approve from the queue → it's live on the Board. Optional award badge. */
export const approve = mutation({
  args: {
    adminId: v.id("admins"),
    shoutoutId: v.id("shoutouts"),
    award: v.optional(v.string()),
  },
  handler: async (ctx, { adminId, shoutoutId, award }) => {
    await assertAdmin(ctx, adminId);
    const s = await ctx.db.get(shoutoutId);
    if (!s) throw new ConvexError("Shout-out not found.");
    await ctx.db.patch(shoutoutId, {
      status: "approved",
      ...(award?.trim() ? { award: award.trim() } : {}),
    });
    await appendActivity(ctx, adminId, "approveShoutout", s.to);
    return "ok";
  },
});

/** Dismiss (delete) a pending or posted shout-out. */
export const dismiss = mutation({
  args: { adminId: v.id("admins"), shoutoutId: v.id("shoutouts") },
  handler: async (ctx, { adminId, shoutoutId }) => {
    await assertAdmin(ctx, adminId);
    const s = await ctx.db.get(shoutoutId);
    if (!s) throw new ConvexError("Shout-out not found.");
    await ctx.db.delete(shoutoutId);
    await appendActivity(ctx, adminId, "dismissShoutout", s.to);
    return "ok";
  },
});

/** One clap per teammate per shout-out. */
export const clap = mutation({
  args: { employeeId: v.id("employees"), shoutoutId: v.id("shoutouts") },
  handler: async (ctx, { employeeId, shoutoutId }) => {
    const e = await ctx.db.get(employeeId);
    if (!e || !e.active) throw new ConvexError("Employee not found.");
    const s = await ctx.db.get(shoutoutId);
    if (!s || s.status !== "approved") throw new ConvexError("Shout-out not found.");
    if (s.clappedBy.includes(employeeId)) return "already-clapped";
    await ctx.db.patch(shoutoutId, {
      claps: s.claps + 1,
      clappedBy: [...s.clappedBy, employeeId],
    });
    return "ok";
  },
});

/** The Board feed + TV: approved shout-outs, newest first. */
export const listApproved = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit = 10 }) => {
    const rows = await ctx.db
      .query("shoutouts")
      .withIndex("by_status", (q) => q.eq("status", "approved"))
      .order("desc")
      .take(limit);
    return rows.map((s) => ({
      shoutoutId: s._id,
      to: s.to,
      from: s.from,
      message: s.message,
      award: s.award ?? null,
      date: s.date,
      claps: s.claps,
      clappedBy: s.clappedBy,
    }));
  },
});

/** Manager queue: pending shout-outs, oldest first. */
export const listPending = query({
  args: { adminId: v.id("admins") },
  handler: async (ctx, { adminId }) => {
    const admin = await ctx.db.get(adminId);
    if (!admin) throw new ConvexError("Manager not found.");
    const rows = await ctx.db
      .query("shoutouts")
      .withIndex("by_status", (q) => q.eq("status", "pending"))
      .collect();
    return rows.sort((a, b) => a._creationTime - b._creationTime);
  },
});
