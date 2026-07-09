// One-shot data operations, run from the CLI against a chosen deployment:
//   bunx convex run ops:applyR16Results --prod
// internalMutation only — none of this is reachable from the client bundle.

import { internalMutation } from "./_generated/server";
import { ConvexError } from "convex/values";
import { api } from "./_generated/api";

type RoundResult = {
  slot: string;
  winner: string;
  result: "FT" | "AET" | "PK";
  winnerGoals: number;
  loserGoals: number;
  pkWinner?: number;
  pkLoser?: number;
};

// 2026 Round of 16 — official full-time results (Wikipedia, "2026 FIFA World
// Cup knockout stage"). Slot order follows convex/lib/schedule.ts:
//   R16-1 Paraguay 0–1 France        R16-5 Brazil 1–2 Norway
//   R16-2 Canada 0–3 Morocco         R16-6 Mexico 2–3 England
//   R16-3 Portugal 0–1 Spain         R16-7 Argentina 3–2 Egypt
//   R16-4 USA 1–4 Belgium            R16-8 Switzerland 0–0 (4–3 p) Colombia
export const R16_RESULTS: RoundResult[] = [
  { slot: "R16-1", winner: "France", result: "FT", winnerGoals: 1, loserGoals: 0 },
  { slot: "R16-2", winner: "Morocco", result: "FT", winnerGoals: 3, loserGoals: 0 },
  { slot: "R16-3", winner: "Spain", result: "FT", winnerGoals: 1, loserGoals: 0 },
  { slot: "R16-4", winner: "Belgium", result: "FT", winnerGoals: 4, loserGoals: 1 },
  { slot: "R16-5", winner: "Norway", result: "FT", winnerGoals: 2, loserGoals: 1 },
  { slot: "R16-6", winner: "England", result: "FT", winnerGoals: 3, loserGoals: 2 },
  { slot: "R16-7", winner: "Argentina", result: "FT", winnerGoals: 3, loserGoals: 2 },
  { slot: "R16-8", winner: "Switzerland", result: "PK", winnerGoals: 0, loserGoals: 0, pkWinner: 4, pkLoser: 3 },
];

const norm = (s: string) => s.trim().toLowerCase();

// Records every result in R16_RESULTS via admin.setResult (so winners
// auto-advance into the QF slots exactly as manual /admin entry would).
// Defensive by design — a slot is skipped, never overwritten, when:
//  - it already has a recorded winner (manual entry via /admin wins), or
//  - neither seeded team matches the expected winner (bad seed/spelling).
// The seeded spelling is what gets recorded, keeping pick scoring — which
// compares against the team strings players picked from — intact.
export const applyR16Results = internalMutation({
  args: {},
  handler: async (ctx) => {
    const [admin] = await ctx.db.query("admins").take(1);
    if (!admin) throw new ConvexError("No admin seeded — run access:setupAdmins first.");

    const report: { slot: string; status: string; note: string }[] = [];
    for (const r of R16_RESULTS) {
      const row = await ctx.db
        .query("results")
        .withIndex("by_slot", (q) => q.eq("slot", r.slot))
        .unique();
      if (!row) {
        report.push({ slot: r.slot, status: "skipped", note: "no results row" });
        continue;
      }
      if (row.winner) {
        report.push({ slot: r.slot, status: "skipped", note: `already recorded (${row.winner})` });
        continue;
      }
      const seededWinner = [row.teamA, row.teamB].find(
        (t) => t && norm(t) === norm(r.winner),
      );
      if (!seededWinner) {
        report.push({
          slot: r.slot,
          status: "skipped",
          note: `expected winner ${r.winner} not in seeded teams (${row.teamA ?? "—"} vs ${row.teamB ?? "—"})`,
        });
        continue;
      }
      await ctx.runMutation(api.admin.setResult, {
        adminId: admin._id,
        slot: r.slot,
        winner: seededWinner,
        result: r.result,
        winnerGoals: r.winnerGoals,
        loserGoals: r.loserGoals,
        pkWinner: r.pkWinner,
        pkLoser: r.pkLoser,
      });
      report.push({ slot: r.slot, status: "recorded", note: `${seededWinner} ${r.result}` });
    }
    return report;
  },
});
