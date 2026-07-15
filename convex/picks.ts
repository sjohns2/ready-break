import { mutation, query } from "./_generated/server";
import { ConvexError, v } from "convex/values";
import { SLOT_IDS } from "./lib/bracket";
import { modeValidator, resultValidator } from "./lib/validators";
import { matchIsLocked } from "./lib/schedule";

const pickValidator = v.object({
  slot: v.string(),
  winner: v.string(),
  mode: modeValidator,
  result: v.optional(resultValidator),
  winnerGoals: v.optional(v.number()),
  loserGoals: v.optional(v.number()),
  pkWinner: v.optional(v.number()),
  pkLoser: v.optional(v.number()),
});

// v.number() is any float64 — NaN, Infinity, negatives and fractions all
// pass the validator. A stored NaN would poison the Final tiebreaker in
// leaderboard.ts (NaN !== NaN empties the champion award), so reject
// anything that isn't a small non-negative integer at the write boundary.
const MAX_SCORE_VALUE = 99;
function assertSaneScore(slot: string, field: string, value: number | undefined) {
  if (value === undefined) return;
  if (!Number.isInteger(value) || value < 0 || value > MAX_SCORE_VALUE) {
    throw new ConvexError(`${slot}: ${field} must be a whole number between 0 and ${MAX_SCORE_VALUE}.`);
  }
}

export const savePicks = mutation({
  args: {
    contestantId: v.id("contestants"),
    picks: v.array(pickValidator),
    submit: v.boolean(),
  },
  handler: async (ctx, { contestantId, picks, submit }) => {
    const settings = await ctx.db
      .query("settings")
      .withIndex("by_key", (q) => q.eq("key", "main"))
      .unique();

    const contestant = await ctx.db.get(contestantId);
    if (!contestant) throw new ConvexError("Contestant not found.");

    const now = Date.now();

    // One pick per slot per submission — a payload carrying two entries for
    // the same match would otherwise insert contradictory rows, and once the
    // slot locks the duplicate could never be reconciled.
    const seenSlots = new Set<string>();
    for (const p of picks) {
      if (seenSlots.has(p.slot)) {
        throw new ConvexError(`Duplicate pick for ${p.slot} in one submission.`);
      }
      seenSlots.add(p.slot);
      assertSaneScore(p.slot, "winnerGoals", p.winnerGoals);
      assertSaneScore(p.slot, "loserGoals", p.loserGoals);
      assertSaneScore(p.slot, "pkWinner", p.pkWinner);
      assertSaneScore(p.slot, "pkLoser", p.pkLoser);
    }

    const existing = await ctx.db
      .query("picks")
      .withIndex("by_contestant", (q) => q.eq("contestantId", contestantId))
      .collect();
    const existingBySlot = new Map(existing.map((p) => [p.slot, p]));

    // Per-match lock check: an incoming pick on a locked slot is only
    // acceptable if it is identical to the stored pick for that slot (the
    // client resending state it can't change). Anything else — a changed
    // value or no stored counterpart at all — rejects the whole submission
    // naming the match, matching the pre-existing all-or-nothing contract.
    for (const p of picks) {
      if (!matchIsLocked(p.slot, settings, now)) continue;
      const stored = existingBySlot.get(p.slot);
      if (
        !stored ||
        stored.winner !== p.winner ||
        stored.mode !== p.mode ||
        stored.result !== p.result ||
        stored.winnerGoals !== p.winnerGoals ||
        stored.loserGoals !== p.loserGoals ||
        stored.pkWinner !== p.pkWinner ||
        stored.pkLoser !== p.pkLoser
      ) {
        throw new ConvexError(`${p.slot} is locked — kickoff has passed.`);
      }
    }

    // Replace-all delete, but skip locked slots — their stored picks must
    // always survive (both when resent identically and when omitted from
    // the payload entirely).
    for (const p of existing) {
      if (matchIsLocked(p.slot, settings, now)) continue;
      await ctx.db.delete(p._id);
    }

    for (const p of picks) {
      if (!SLOT_IDS.includes(p.slot)) continue;
      // Locked slots were validated above as identical-to-stored (or the
      // whole save would have already rejected) — don't insert a duplicate
      // row on top of the preserved one.
      if (matchIsLocked(p.slot, settings, now)) continue;
      await ctx.db.insert("picks", { contestantId, ...p });
    }
    if (submit) await ctx.db.patch(contestantId, { submitted: true });
    return "ok";
  },
});

export const getPicks = query({
  args: { contestantId: v.optional(v.id("contestants")) },
  handler: async (ctx, { contestantId }) => {
    if (!contestantId) return [];
    return await ctx.db
      .query("picks")
      .withIndex("by_contestant", (q) => q.eq("contestantId", contestantId))
      .collect();
  },
});

// Finished matches: results with a recorded winner, any round. Powers the
// tutorial scoring reveal (R32) and the daily recap (scored rounds) — public
// data, since these are real match outcomes.
export const getFinishedResults = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("results").collect();
    return rows
      .filter((r) => r.winner)
      .map((r) => ({
        slot: r.slot,
        teamA: r.teamA,
        teamB: r.teamB,
        winner: r.winner,
        result: r.result,
        winnerGoals: r.winnerGoals,
        loserGoals: r.loserGoals,
        pkWinner: r.pkWinner,
        pkLoser: r.pkLoser,
      }));
  },
});

// Live matchups for every slot: the admin-seeded R32/R16 rows plus whatever
// setResult's cascade has filled in downstream (QF/SF/F winners, BM losers).
// Named for its original R32+R16 scope; widened for BM in Phase 01 and for
// the remaining knockout rounds once the R16 finished — the bracket UI
// prefers these real teams over the player's pick-derived predictions.
export const getR32AndR16Teams = query({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db.query("results").collect();
    const map: Record<string, { teamA?: string; teamB?: string }> = {};
    for (const r of rows) {
      map[r.slot] = { teamA: r.teamA, teamB: r.teamB };
    }
    return map;
  },
});
