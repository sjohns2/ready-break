import { mutation, query } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { Doc } from "./_generated/dataModel";
import { SLOTS } from "./lib/bracket";
import { hashPin, verifyPin } from "./lib/crypto";
import { isFourDigitPin } from "./lib/pin";
import {
  migrateContestant,
  migratePick,
  migrateResult,
} from "./lib/migrate";
import { JOIN_CLOSES_AT } from "./lib/schedule";

// Default auto-lock for R16: July 4, 2026 at 17:00 UTC (1:00 PM ET).
export const R16_DEFAULT_LOCK_AT = Date.UTC(2026, 6, 4, 17, 0, 0);

// Run ONCE to initialize settings + an empty results row per slot.
export const setup = mutation({
  args: { accessCode: v.string() }, // adminCode arg DROPPED — see ADR pipeline
  handler: async (ctx, { accessCode }) => {
    const existing = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    // setup is unauthenticated by design for first-run bootstrapping, so it
    // must never touch a live contest: once settings exist, changing the
    // access code goes through the admin-gated updateCodes/rotateAccessCode.
    if (existing) {
      throw new ConvexError(
        "Already set up — rotate the access code via admin.updateCodes or admin.rotateAccessCode.",
      );
    }
    await ctx.db.insert("settings", {
      key: "main",
      r32LockAt: undefined,
      r32Locked: false,
      r16LockAt: R16_DEFAULT_LOCK_AT,
      r16Locked: false,
      accessCode,
    });
    for (const slot of SLOTS) {
      const row = await ctx.db
        .query("results")
        .withIndex("by_slot", (q) => q.eq("slot", slot.id))
        .unique();
      if (!row) await ctx.db.insert("results", { slot: slot.id });
    }
    return "ok";
  },
});

// Migrates legacy data — call once after Phase 01 lands in dev.
//   * contestants.bracketType dropped; pinHash filled with sentinel for legacy rows.
//   * picks.method renamed to result; mode defaulted to "simple".
//   * results.method renamed to result.
//   * settings.adminCode left in storage (Convex has no schema-level drop),
//     but the field is no longer in the validator and is ignored on reads.
export const migrate = mutation({
  args: {},
  handler: async (ctx) => {
    // Legacy rows may still carry fields dropped from the current schema
    // (`bracketType` on contestants, `method` on picks/results) and may
    // predate `pinHash`. These intersection types describe that transitional
    // shape without resorting to `any`.
    type LegacyContestant = Doc<"contestants"> & { bracketType?: string; pinHash?: string };
    type LegacyPick = Doc<"picks"> & { method?: string };
    type LegacyResult = Doc<"results"> & { method?: string };

    const contestants = await ctx.db.query("contestants").collect();
    for (const c of contestants) {
      const legacy = c as LegacyContestant;
      const needsPinHash = !legacy.pinHash;
      if (needsPinHash) {
        // The sentinel must be unguessable: recover() accepts any string as
        // the PIN, so a derivable plaintext (e.g. one built from the public
        // name) would let anyone take over a migrated contestant. A random
        // placeholder can never verify — legacy players go through the
        // forgot-PIN flow instead.
        const rand = crypto.getRandomValues(new Uint8Array(16));
        const randomHex = Array.from(rand, (b) => b.toString(16).padStart(2, "0")).join("");
        const sentinel = await hashPin(`__legacy__::${randomHex}`);
        await ctx.db.patch(c._id, migrateContestant(legacy, sentinel));
      } else {
        await ctx.db.patch(c._id, migrateContestant(legacy, legacy.pinHash));
      }
    }
    const picks = await ctx.db.query("picks").collect();
    for (const p of picks) {
      const legacy = p as LegacyPick;
      await ctx.db.patch(p._id, migratePick(legacy));
    }
    const results = await ctx.db.query("results").collect();
    for (const r of results) {
      const legacy = r as LegacyResult;
      await ctx.db.patch(r._id, migrateResult(legacy));
    }
    // Ensure R32 + BM result rows exist.
    for (const slot of SLOTS) {
      const row = await ctx.db
        .query("results")
        .withIndex("by_slot", (q) => q.eq("slot", slot.id))
        .unique();
      if (!row) await ctx.db.insert("results", { slot: slot.id });
    }
    return "ok";
  },
});

/**
 * Phase 02 read API per ADR 0008 — extended to expose the access-code
 * validity + literal code the join gate needs. Always returns the same
 * shape regardless of whether the settings row exists; the gate UI
 * branches on `accessCodeValid`.
 */
export const getSettings = query({
  args: {},
  handler: async (ctx) => {
    const s = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    return {
      r32LockAt: s?.r32LockAt ?? null,
      r32Locked: !!s?.r32Locked,
      r16LockAt: s?.r16LockAt ?? null,
      r16Locked: !!s?.r16Locked,
      accessCode: s?.accessCode ?? null,
      accessCodeValid: !!s?.accessCode,
    };
  },
});

/**
 * Phase 02 contract — join is the gate + create contestant path. Returns a
 * structured `{ contestantId }` so the client can route to the dashboard or
 * the recover flow without a second query. Throws `"NAME_TAKEN"` (verbatim
 * token; Phase 06 client reads this to flip into the recover flow) when the
 * first+last name pair already has a row.
 */
export const join = mutation({
  args: {
    code: v.string(),
    firstName: v.string(),
    lastName: v.string(),
    pin: v.string(),
  },
  handler: async (ctx, args) => {
    const s = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    if (!s) throw new ConvexError("Contest not set up yet.");
    if (args.code.trim().toUpperCase() !== s.accessCode.trim().toUpperCase()) {
      throw new ConvexError("Wrong access code.");
    }
    // Per-match locking: latecomers may join and pick whatever hasn't kicked
    // off. Joining only closes at the Final's kickoff — or the manual
    // emergency switch.
    const joinClosed = !!s.r16Locked || Date.now() >= JOIN_CLOSES_AT;
    if (joinClosed) throw new ConvexError("Joining is closed — the Final has kicked off.");

    const firstTrim = args.firstName.trim();
    const lastTrim = args.lastName.trim();
    const existing = await ctx.db
      .query("contestants")
      .withIndex("by_name", (q) =>
        q.eq("firstName", firstTrim).eq("lastName", lastTrim))
      .unique();
    if (existing) throw new ConvexError("NAME_TAKEN");

    const pinHash = await hashPin(args.pin.trim());
    const id = await ctx.db.insert("contestants", {
      firstName: firstTrim,
      lastName: lastTrim,
      pinHash,
      submitted: false,
    });
    return { contestantId: id };
  },
});

/**
 * Phase 02 recover — re-link an existing contestant on a new device or
 * after a `localStorage` clear. Verifies the PIN via the same verifyPin
 * helper as Phase 01 admin login will reuse; throws "Contestant not found"
 * when the name doesn't match and "Wrong PIN" on a hash mismatch.
 */
export const recover = mutation({
  args: {
    firstName: v.string(),
    lastName: v.string(),
    pin: v.string(),
  },
  handler: async (ctx, args) => {
    const firstTrim = args.firstName.trim();
    const lastTrim = args.lastName.trim();
    const c = await ctx.db
      .query("contestants")
      .withIndex("by_name", (q) =>
        q.eq("firstName", firstTrim).eq("lastName", lastTrim))
      .unique();
    if (!c) throw new ConvexError("Contestant not found.");
    const ok = await verifyPin(args.pin.trim(), c.pinHash);
    if (!ok) throw new ConvexError("Wrong PIN.");
    // Proving PIN possession cancels any open forgot-PIN request, so the
    // admin queue can't strand a stale entry that would later clobber a
    // working PIN.
    if (c.pinResetRequestedAt != null) {
      await ctx.db.patch(c._id, { pinResetRequestedAt: undefined });
    }
    return { contestantId: c._id, mustChangePin: !!c.mustChangePin };
  },
});

/**
 * "Forgot PIN?" request (2026-07 PIN-reset spec). Validates the name maps to
 * a real contestant so the admin queue stays clean; re-requests just refresh
 * the timestamp (idempotent — no duplicate queue entries). The admin clears
 * the flag by issuing a temp PIN via `admin.resetPlayerPin`.
 */
export const requestPinReset = mutation({
  args: { firstName: v.string(), lastName: v.string() },
  handler: async (ctx, args) => {
    const firstTrim = args.firstName.trim();
    const lastTrim = args.lastName.trim();
    const c = await ctx.db
      .query("contestants")
      .withIndex("by_name", (q) =>
        q.eq("firstName", firstTrim).eq("lastName", lastTrim))
      .unique();
    if (!c) throw new ConvexError("No bracket found under that name.");
    await ctx.db.patch(c._id, { pinResetRequestedAt: Date.now() });
    return "ok";
  },
});

/**
 * Set a new PIN, proving possession of the current one (the bearer
 * contestantId alone can never set a PIN). Used by the forced-change step
 * after a temp-PIN recover; also serves as a voluntary PIN change. Clears
 * `mustChangePin` — patching to undefined removes the field.
 */
export const changePin = mutation({
  args: {
    contestantId: v.id("contestants"),
    currentPin: v.string(),
    newPin: v.string(),
  },
  handler: async (ctx, args) => {
    const c = await ctx.db.get(args.contestantId);
    if (!c) throw new ConvexError("Contestant not found.");
    const ok = await verifyPin(args.currentPin.trim(), c.pinHash);
    if (!ok) throw new ConvexError("Wrong PIN.");
    const newPin = args.newPin.trim();
    if (!isFourDigitPin(newPin)) throw new ConvexError("PIN must be 4 digits.");
    const pinHash = await hashPin(newPin);
    await ctx.db.patch(args.contestantId, { pinHash, mustChangePin: undefined });
    return "ok";
  },
});

/**
 * Phase 02 admin seeding per ADR 0007 — count-then-create.
 * Run ONCE from the dashboard. Re-runs reject with a clear error pointing
 * the operator at `admin.resetAdminPassword` for password recovery.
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
    if (admins.length === 0) {
      throw new Error("Provide at least one admin.");
    }
    const existing = await ctx.db.query("admins").take(2);
    if (existing.length > 0) {
      throw new Error("Admins already seeded; use admin.resetAdminPassword to recover.");
    }
    const ids: Array<{ username: string; adminId: string }> = [];
    for (const a of admins) {
      const username = a.username.trim();
      const displayName = a.displayName.trim();
      const passwordHash = await hashPin(a.password);
      const id = await ctx.db.insert("admins", {
        username,
        displayName,
        passwordHash,
      });
      ids.push({ username, adminId: id });
    }
    return ids;
  },
});

/**
 * Phase 02 read API per ADR 0008 — surface the access-code + admin
 * presence signals the new client pages need (Join gate, Admin login,
 * dashboard QR fallback). Deliberately omits admin password hashes.
 */
export const isSeeded = query({
  args: {},
  handler: async (ctx) => {
    const s = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();
    const adminRows = await ctx.db.query("admins").take(1);
    return {
      accessCode: s?.accessCode ?? null,
      adminsSeeded: adminRows.length > 0,
    };
  },
});

export const getContestant = query({
  args: { contestantId: v.optional(v.id("contestants")) },
  handler: async (ctx, { contestantId }) => {
    if (!contestantId) return null;
    return await ctx.db.get(contestantId);
  },
});
