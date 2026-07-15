// Manager surface: login (carried over from the bracket era unchanged),
// roster management, and the employee PIN-reset queue. Every mutation takes
// the caller's adminId and re-verifies it via assertAdmin; destructive ops
// re-prompt the password (ADR 0006).

import { mutation, query } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { assertAdmin, assertAdminWithPassword, appendActivity } from "./lib/admin";
import { hashPin, verifyPin } from "./lib/crypto";
import { generateTempPin } from "./lib/pin";
import { normalizeCode } from "./lib/employee";

// =====================================================================
// Auth
// =====================================================================

// Username + password → { adminId, displayName }. The client persists the id
// in localStorage and re-sends it on every subsequent admin.* call.
export const login = mutation({
  args: { username: v.string(), password: v.string() },
  handler: async (ctx, { username, password }) => {
    const a = await ctx.db
      .query("admins")
      .withIndex("by_username", (q) => q.eq("username", username.trim()))
      .unique();
    if (!a) throw new ConvexError("Manager not found.");
    const ok = await verifyPin(password, a.passwordHash);
    if (!ok) throw new ConvexError("Wrong password.");
    return { adminId: a._id, displayName: a.displayName };
  },
});

// Lightweight session check for the dashboard: is the stored adminId still a
// real manager row?
export const verifySession = query({
  args: { adminId: v.id("admins") },
  handler: async (ctx, { adminId }) => {
    const row = await ctx.db.get(adminId);
    return !!row;
  },
});

export const isSeeded = query({
  args: {},
  handler: async (ctx) => {
    const first = await ctx.db.query("admins").take(1);
    return { adminsSeeded: first.length > 0 };
  },
});

/**
 * One-shot manager seeding (count-then-create). Run from the CLI:
 *   bunx convex run admin:setupAdmins '{"admins":[{"username":...,"displayName":...,"password":...}]}'
 * Re-runs reject; password recovery goes through resetAdminPassword.
 */
export const setupAdmins = mutation({
  args: {
    admins: v.array(
      v.object({
        username: v.string(),
        displayName: v.string(),
        password: v.string(),
      }),
    ),
  },
  handler: async (ctx, { admins }) => {
    if (admins.length === 0) throw new Error("Provide at least one manager.");
    const existing = await ctx.db.query("admins").take(1);
    if (existing.length > 0) {
      throw new Error("Managers already seeded; use admin.resetAdminPassword to recover.");
    }
    const ids: Array<{ username: string; adminId: string }> = [];
    for (const a of admins) {
      const id = await ctx.db.insert("admins", {
        username: a.username.trim(),
        displayName: a.displayName.trim(),
        passwordHash: await hashPin(a.password),
      });
      ids.push({ username: a.username.trim(), adminId: id });
    }
    return ids;
  },
});

// Rotate an admin password (own or another manager's), re-prompting the
// caller's current password.
export const resetAdminPassword = mutation({
  args: {
    adminId: v.id("admins"),
    password: v.string(),
    targetAdminId: v.id("admins"),
    newPassword: v.string(),
  },
  handler: async (ctx, { adminId, password, targetAdminId, newPassword }) => {
    await assertAdminWithPassword(ctx, adminId, password, verifyPin);
    await ctx.db.patch(targetAdminId, { passwordHash: await hashPin(newPassword) });
    await appendActivity(ctx, adminId, "resetAdminPassword", `admins:${targetAdminId}`);
    return "ok";
  },
});

// =====================================================================
// Roster
// =====================================================================

/**
 * Bulk-add employees (paste the roster once, add stragglers later).
 * Duplicate employee IDs — in the payload or already on the roster — are
 * skipped and reported, not errors: re-pasting a roster must be safe.
 */
export const addEmployees = mutation({
  args: {
    adminId: v.id("admins"),
    employees: v.array(
      v.object({
        employeeCode: v.string(),
        firstName: v.string(),
        lastName: v.string(),
      }),
    ),
  },
  handler: async (ctx, { adminId, employees }) => {
    await assertAdmin(ctx, adminId);
    const added: string[] = [];
    const skipped: string[] = [];
    for (const e of employees) {
      const code = normalizeCode(e.employeeCode);
      const firstName = e.firstName.trim();
      const lastName = e.lastName.trim();
      if (!code || !firstName) {
        skipped.push(code || "(blank)");
        continue;
      }
      const existing = await ctx.db
        .query("employees")
        .withIndex("by_code", (q) => q.eq("employeeCode", code))
        .unique();
      if (existing) {
        skipped.push(code);
        continue;
      }
      await ctx.db.insert("employees", {
        employeeCode: code,
        firstName,
        lastName,
        active: true,
      });
      added.push(code);
    }
    await appendActivity(ctx, adminId, "addEmployees", `${added.length} added`);
    return { added, skipped };
  },
});

// Deactivate instead of delete: past huddle assignments keep their names and
// the badge ID can't be accidentally re-registered by a stranger.
export const setEmployeeActive = mutation({
  args: {
    adminId: v.id("admins"),
    employeeId: v.id("employees"),
    active: v.boolean(),
  },
  handler: async (ctx, { adminId, employeeId, active }) => {
    await assertAdmin(ctx, adminId);
    const e = await ctx.db.get(employeeId);
    if (!e) throw new ConvexError("Employee not found.");
    await ctx.db.patch(employeeId, { active });
    await appendActivity(
      ctx,
      adminId,
      active ? "activateEmployee" : "deactivateEmployee",
      e.employeeCode,
    );
    return "ok";
  },
});

// Roster list for the dashboard: claim state + pending-reset flag included,
// pinHash never returned.
export const listEmployees = query({
  args: { adminId: v.id("admins") },
  handler: async (ctx, { adminId }) => {
    const admin = await ctx.db.get(adminId);
    if (!admin) throw new ConvexError("Manager not found.");
    const all = await ctx.db.query("employees").collect();
    return all
      .map((e) => ({
        employeeId: e._id,
        employeeCode: e.employeeCode,
        firstName: e.firstName,
        lastName: e.lastName,
        active: e.active,
        claimed: !!e.pinHash,
        pinResetRequestedAt: e.pinResetRequestedAt ?? null,
      }))
      .sort((a, b) =>
        `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`),
      );
  },
});

// =====================================================================
// Employee PIN resets
// =====================================================================

/**
 * Issue a system-generated temp PIN for an employee. Re-prompts the
 * manager's password; the temp PIN is returned ONCE in plaintext to relay
 * verbally, storage stays hash-only. mustChangePin forces the employee to
 * choose a new PIN before their session persists.
 */
export const resetEmployeePin = mutation({
  args: {
    adminId: v.id("admins"),
    password: v.string(),
    employeeId: v.id("employees"),
  },
  handler: async (ctx, { adminId, password, employeeId }) => {
    await assertAdminWithPassword(ctx, adminId, password, verifyPin);
    const e = await ctx.db.get(employeeId);
    if (!e) throw new ConvexError("Employee not found.");
    const tempPin = generateTempPin();
    await ctx.db.patch(employeeId, {
      pinHash: await hashPin(tempPin),
      mustChangePin: true,
      pinResetRequestedAt: undefined,
    });
    await appendActivity(ctx, adminId, "resetEmployeePin", e.employeeCode);
    return { tempPin };
  },
});

// Open forgot-PIN requests, oldest first. Store-roster scale: full scan fine.
export const pendingPinResets = query({
  args: { adminId: v.id("admins") },
  handler: async (ctx, { adminId }) => {
    const admin = await ctx.db.get(adminId);
    if (!admin) throw new ConvexError("Manager not found.");
    const all = await ctx.db.query("employees").collect();
    return all
      .filter((e) => e.pinResetRequestedAt != null)
      .sort((a, b) => (a.pinResetRequestedAt ?? 0) - (b.pinResetRequestedAt ?? 0))
      .map((e) => ({
        employeeId: e._id,
        employeeCode: e.employeeCode,
        firstName: e.firstName,
        lastName: e.lastName,
        requestedAt: e.pinResetRequestedAt ?? 0,
      }));
  },
});

// =====================================================================
// Activity feed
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
