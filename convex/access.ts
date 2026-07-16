// Employee-facing auth: claim your employee ID with a PIN on first sign-in,
// then sign in with ID + PIN from any device. The session is the employee's
// document _id held in localStorage (bearer-style, same trust model the
// manager side uses) — fine for a single store's break-room app.

import { mutation, query, type QueryCtx } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { hashPin, verifyPin } from "./lib/crypto";
import { isFourDigitPin } from "./lib/pin";
import { normalizeCode } from "./lib/employee";

async function findByCode(ctx: QueryCtx, employeeCode: string) {
  return await ctx.db
    .query("employees")
    .withIndex("by_code", (q) => q.eq("employeeCode", normalizeCode(employeeCode)))
    .unique();
}

/**
 * First sign-in: the employee types the ID a manager put on the roster and
 * chooses their PIN. Throws the verbatim token "ALREADY_CLAIMED" when the ID
 * already has a PIN — the client flips to the sign-in tab, mirroring the
 * NAME_TAKEN pattern from the bracket era.
 */
export const claim = mutation({
  args: { employeeCode: v.string(), pin: v.string() },
  handler: async (ctx, args) => {
    const e = await findByCode(ctx, args.employeeCode);
    if (!e) {
      throw new ConvexError("No employee found with that ID — ask a manager to add you to the roster.");
    }
    if (!e.active) throw new ConvexError("That employee ID is inactive — see a manager.");
    if (e.pinHash) throw new ConvexError("ALREADY_CLAIMED");
    const pin = args.pin.trim();
    if (!isFourDigitPin(pin)) throw new ConvexError("PIN must be 4 digits.");
    await ctx.db.patch(e._id, { pinHash: await hashPin(pin) });
    return { employeeId: e._id, firstName: e.firstName };
  },
});

/**
 * Returning sign-in from any device. Throws the verbatim token "NOT_CLAIMED"
 * when the ID exists but has no PIN yet — the client flips to the claim tab.
 * `mustChangePin` (temp PIN issued by a manager) works like the bracket-era
 * recover: the client must complete changePin before persisting the session.
 */
export const signIn = mutation({
  args: { employeeCode: v.string(), pin: v.string() },
  handler: async (ctx, args) => {
    const e = await findByCode(ctx, args.employeeCode);
    if (!e) {
      throw new ConvexError("No employee found with that ID — ask a manager to add you to the roster.");
    }
    if (!e.active) throw new ConvexError("That employee ID is inactive — see a manager.");
    if (!e.pinHash) throw new ConvexError("NOT_CLAIMED");
    const ok = await verifyPin(args.pin.trim(), e.pinHash);
    if (!ok) throw new ConvexError("Wrong PIN.");
    // Proving PIN possession cancels any open forgot-PIN request.
    if (e.pinResetRequestedAt != null) {
      await ctx.db.patch(e._id, { pinResetRequestedAt: undefined });
    }
    return {
      employeeId: e._id,
      firstName: e.firstName,
      mustChangePin: !!e.mustChangePin,
    };
  },
});

/**
 * "Forgot PIN?" — flags the employee for the manager queue. The manager
 * issues a temp PIN from the dashboard (admin.resetEmployeePin).
 */
export const requestPinReset = mutation({
  args: { employeeCode: v.string() },
  handler: async (ctx, args) => {
    const e = await findByCode(ctx, args.employeeCode);
    if (!e) throw new ConvexError("No employee found with that ID.");
    await ctx.db.patch(e._id, { pinResetRequestedAt: Date.now() });
    return "ok";
  },
});

/**
 * Set a new PIN, proving possession of the current one. Used by the forced
 * change after a temp-PIN sign-in and as a voluntary PIN change.
 */
export const changePin = mutation({
  args: {
    employeeId: v.id("employees"),
    currentPin: v.string(),
    newPin: v.string(),
  },
  handler: async (ctx, args) => {
    const e = await ctx.db.get(args.employeeId);
    if (!e) throw new ConvexError("Employee not found.");
    if (!e.pinHash) throw new ConvexError("This ID hasn't been claimed yet.");
    const ok = await verifyPin(args.currentPin.trim(), e.pinHash);
    if (!ok) throw new ConvexError("Wrong PIN.");
    const newPin = args.newPin.trim();
    if (!isFourDigitPin(newPin)) throw new ConvexError("PIN must be 4 digits.");
    await ctx.db.patch(args.employeeId, {
      pinHash: await hashPin(newPin),
      mustChangePin: undefined,
    });
    return "ok";
  },
});

// Crew size for the icebreaker TileDots ("11/14 answered"): active roster
// entries that have actually signed up.
export const teamSize = query({
  args: {},
  handler: async (ctx) => {
    const all = await ctx.db.query("employees").collect();
    return all.filter((e) => e.active && e.pinHash).length;
  },
});

// Session hydration for the employee pages. Never returns the pinHash.
export const getEmployee = query({
  args: { employeeId: v.optional(v.id("employees")) },
  handler: async (ctx, { employeeId }) => {
    if (!employeeId) return null;
    const e = await ctx.db.get(employeeId);
    if (!e) return null;
    return {
      _id: e._id,
      employeeCode: e.employeeCode,
      firstName: e.firstName,
      lastName: e.lastName,
      active: e.active,
    };
  },
});
