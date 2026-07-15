// Huddle lifecycle: managers draft huddles (days in advance), publish them,
// and drive the break-room TV by setting liveSection. Employees read
// published huddles, answer the icebreaker, and send shout-outs.

import { mutation, query } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { assertAdmin, appendActivity } from "./lib/admin";
import {
  HUDDLE_DATE_RE,
  sectionIdValidator,
  recognitionValidator,
  numbersValidator,
  announcementValidator,
  trainingValidator,
  assignmentValidator,
} from "./lib/huddle";

const MAX_ANSWER_LEN = 280;
const MAX_SHOUTOUT_LEN = 280;

// =====================================================================
// Manager: lifecycle
// =====================================================================

export const create = mutation({
  args: {
    adminId: v.id("admins"),
    date: v.string(),
    icebreakerQuestion: v.optional(v.string()),
  },
  handler: async (ctx, { adminId, date, icebreakerQuestion }) => {
    await assertAdmin(ctx, adminId);
    if (!HUDDLE_DATE_RE.test(date)) throw new ConvexError("Date must be YYYY-MM-DD.");
    const existing = await ctx.db
      .query("huddles")
      .withIndex("by_date", (q) => q.eq("date", date))
      .unique();
    if (existing) throw new ConvexError(`A huddle for ${date} already exists.`);
    const huddleId = await ctx.db.insert("huddles", {
      date,
      status: "draft",
      icebreakerQuestion: icebreakerQuestion?.trim() || undefined,
      recognitions: [],
      numbers: { kpis: [] },
      announcements: [],
      assignments: [],
    });
    await appendActivity(ctx, adminId, "createHuddle", date);
    return { huddleId };
  },
});

/**
 * Section-level patch: only the fields present are written, so each
 * dashboard section saves independently. Arrays replace wholesale — the
 * dashboard edits them as a unit.
 */
export const update = mutation({
  args: {
    adminId: v.id("admins"),
    huddleId: v.id("huddles"),
    patch: v.object({
      icebreakerQuestion: v.optional(v.string()),
      recognitions: v.optional(v.array(recognitionValidator)),
      numbers: v.optional(numbersValidator),
      announcements: v.optional(v.array(announcementValidator)),
      training: v.optional(v.union(trainingValidator, v.null())),
      assignments: v.optional(v.array(assignmentValidator)),
    }),
  },
  handler: async (ctx, { adminId, huddleId, patch }) => {
    await assertAdmin(ctx, adminId);
    const h = await ctx.db.get(huddleId);
    if (!h) throw new ConvexError("Huddle not found.");
    const { training, ...rest } = patch;
    await ctx.db.patch(huddleId, {
      ...rest,
      // v.null() is the explicit "remove the training block" signal —
      // Convex drops fields patched to undefined.
      ...(training !== undefined ? { training: training ?? undefined } : {}),
    });
    await appendActivity(ctx, adminId, "updateHuddle", h.date);
    return "ok";
  },
});

export const setStatus = mutation({
  args: {
    adminId: v.id("admins"),
    huddleId: v.id("huddles"),
    status: v.union(v.literal("draft"), v.literal("published")),
  },
  handler: async (ctx, { adminId, huddleId, status }) => {
    await assertAdmin(ctx, adminId);
    const h = await ctx.db.get(huddleId);
    if (!h) throw new ConvexError("Huddle not found.");
    await ctx.db.patch(huddleId, { status });
    await appendActivity(ctx, adminId, status === "published" ? "publishHuddle" : "unpublishHuddle", h.date);
    return "ok";
  },
});

export const remove = mutation({
  args: { adminId: v.id("admins"), huddleId: v.id("huddles") },
  handler: async (ctx, { adminId, huddleId }) => {
    await assertAdmin(ctx, adminId);
    const h = await ctx.db.get(huddleId);
    if (!h) throw new ConvexError("Huddle not found.");
    const answers = await ctx.db
      .query("icebreakerAnswers")
      .withIndex("by_huddle", (q) => q.eq("huddleId", huddleId))
      .collect();
    for (const a of answers) await ctx.db.delete(a._id);
    await ctx.db.delete(huddleId);
    await appendActivity(ctx, adminId, "deleteHuddle", h.date);
    return "ok";
  },
});

// Drive the TV: which section is on screen. null = title/overview slide.
export const setLiveSection = mutation({
  args: {
    adminId: v.id("admins"),
    huddleId: v.id("huddles"),
    section: v.union(sectionIdValidator, v.null()),
  },
  handler: async (ctx, { adminId, huddleId, section }) => {
    await assertAdmin(ctx, adminId);
    const h = await ctx.db.get(huddleId);
    if (!h) throw new ConvexError("Huddle not found.");
    await ctx.db.patch(huddleId, { liveSection: section ?? undefined });
    return "ok";
  },
});

// =====================================================================
// Queries
// =====================================================================

// Everything, drafts included — dashboard only (adminId-gated).
export const listAll = query({
  args: { adminId: v.id("admins") },
  handler: async (ctx, { adminId }) => {
    const admin = await ctx.db.get(adminId);
    if (!admin) throw new ConvexError("Manager not found.");
    const all = await ctx.db.query("huddles").collect();
    return all.sort((a, b) => b.date.localeCompare(a.date));
  },
});

// The employee/TV read path: published huddles only. `date` comes from the
// client so "today" is store-local, never the server clock.
export const getForDate = query({
  args: { date: v.string() },
  handler: async (ctx, { date }) => {
    const h = await ctx.db
      .query("huddles")
      .withIndex("by_date", (q) => q.eq("date", date))
      .unique();
    if (!h || h.status !== "published") return null;
    return h;
  },
});

// Past published huddles for the archive ("I missed the huddle"), newest
// first, excluding dates after `until` (drafts scheduled ahead stay hidden).
export const listPublished = query({
  args: { until: v.string(), limit: v.optional(v.number()) },
  handler: async (ctx, { until, limit = 14 }) => {
    const all = await ctx.db.query("huddles").collect();
    return all
      .filter((h) => h.status === "published" && h.date <= until)
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit)
      .map((h) => ({
        huddleId: h._id,
        date: h.date,
        icebreakerQuestion: h.icebreakerQuestion ?? null,
        announcementCount: h.announcements.length,
        trainingTitle: h.training?.title ?? null,
      }));
  },
});

// Single published huddle by id (archive detail view).
export const get = query({
  args: { huddleId: v.id("huddles") },
  handler: async (ctx, { huddleId }) => {
    const h = await ctx.db.get(huddleId);
    if (!h || h.status !== "published") return null;
    return h;
  },
});

// =====================================================================
// Employee: icebreaker + shout-outs
// =====================================================================

/**
 * One answer per employee per huddle — re-submitting replaces (people love
 * editing their island picks). Streams straight onto the TV via
 * listIcebreakerAnswers' reactivity.
 */
export const submitIcebreakerAnswer = mutation({
  args: {
    employeeId: v.id("employees"),
    huddleId: v.id("huddles"),
    answer: v.string(),
  },
  handler: async (ctx, { employeeId, huddleId, answer }) => {
    const e = await ctx.db.get(employeeId);
    if (!e || !e.active) throw new ConvexError("Employee not found.");
    const h = await ctx.db.get(huddleId);
    if (!h || h.status !== "published") throw new ConvexError("Huddle not found.");
    const text = answer.trim();
    if (!text) throw new ConvexError("Answer can't be empty.");
    if (text.length > MAX_ANSWER_LEN) {
      throw new ConvexError(`Keep it under ${MAX_ANSWER_LEN} characters.`);
    }
    const existing = await ctx.db
      .query("icebreakerAnswers")
      .withIndex("by_huddle_employee", (q) =>
        q.eq("huddleId", huddleId).eq("employeeId", employeeId),
      )
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, { answer: text });
    } else {
      await ctx.db.insert("icebreakerAnswers", { huddleId, employeeId, answer: text });
    }
    return "ok";
  },
});

// Answers with first names, oldest first — the TV list and the phone list.
export const listIcebreakerAnswers = query({
  args: { huddleId: v.id("huddles") },
  handler: async (ctx, { huddleId }) => {
    const answers = await ctx.db
      .query("icebreakerAnswers")
      .withIndex("by_huddle", (q) => q.eq("huddleId", huddleId))
      .collect();
    const out = [];
    for (const a of answers.sort((x, y) => x._creationTime - y._creationTime)) {
      const e = await ctx.db.get(a.employeeId);
      out.push({
        answerId: a._id,
        employeeId: a.employeeId,
        name: e ? `${e.firstName} ${e.lastName.charAt(0)}.`.trim() : "Someone",
        answer: a.answer,
      });
    }
    return out;
  },
});

/**
 * Peer shout-out from an employee's phone: appended to the huddle's
 * recognitions with `from` set to the sender's first name. Managers curate
 * the list from the dashboard (huddles.update replaces the array).
 */
export const addRecognition = mutation({
  args: {
    employeeId: v.id("employees"),
    huddleId: v.id("huddles"),
    to: v.string(),
    message: v.string(),
  },
  handler: async (ctx, { employeeId, huddleId, to, message }) => {
    const e = await ctx.db.get(employeeId);
    if (!e || !e.active) throw new ConvexError("Employee not found.");
    const h = await ctx.db.get(huddleId);
    if (!h || h.status !== "published") throw new ConvexError("Huddle not found.");
    const toTrim = to.trim();
    const msg = message.trim();
    if (!toTrim || !msg) throw new ConvexError("Who are you shouting out, and for what?");
    if (msg.length > MAX_SHOUTOUT_LEN) {
      throw new ConvexError(`Keep it under ${MAX_SHOUTOUT_LEN} characters.`);
    }
    await ctx.db.patch(huddleId, {
      recognitions: [
        ...h.recognitions,
        { to: toTrim, from: e.firstName, message: msg },
      ],
    });
    return "ok";
  },
});
