// Pure helper: given a picks map, return a new picks map with downstream slots
// invalidated when their predicted candidates no longer include the saved winner.
//
// Special case: "BM" is fed by the *losers* of SF slots, not their winners. The
// "predicted loser" of an SF is whichever of its feeder winners isn't picked as
// the SF winner; if the SF pick doesn't match either feeder, the predicted
// loser is undefined.
//
// Conservative cascade: only fires when ALL feeders of a slot are well-defined.
// If any feeder is undefined (the player hasn't picked it yet), we don't
// cascade — that would let early picks be wrongly invalidated when the player
// fills in upstream slots.

import { SLOTS, feederSlots } from "./bracket";

export type PicksMap = Record<string, { winner?: string }>;

// Real matchups from recorded results (results table): setResult's cascade
// fills downstream slots position-by-position, so teamA/teamB line up with the
// feeder order used for predicted candidates below.
export type RealTeamsMap = Record<string, { teamA?: string; teamB?: string }>;

// Predicted loser of an SF slot = the other QF winner (when SF winner matches
// one of its feeders); otherwise undefined.
export function predictedLoser(slotId: string, picks: PicksMap): string | undefined {
  const feeders = feederSlots(slotId);
  if (!feeders) return undefined;
  const [a, b] = feeders;
  const pa = picks[a]?.winner;
  const pb = picks[b]?.winner;
  const sw = picks[slotId]?.winner;
  if (!pa || !pb || !sw) return undefined;
  if (sw === pa) return pb;
  if (sw === pb) return pa;
  return undefined;
}

// Candidates for a slot: real teams (advanced by recorded results) win
// position-by-position; the player's predicted winners fill any side that
// isn't decided yet — the same merge the pick card renders.
export function candidates(
  slotId: string,
  picks: PicksMap,
  real?: RealTeamsMap,
): (string | undefined)[] {
  const r = real?.[slotId] ?? {};
  if (slotId === "BM") {
    return [
      r.teamA ?? predictedLoser("SF-1", picks),
      r.teamB ?? predictedLoser("SF-2", picks),
    ];
  }
  const feeders = feederSlots(slotId);
  if (!feeders) return [undefined, undefined];
  return [r.teamA ?? picks[feeders[0]]?.winner, r.teamB ?? picks[feeders[1]]?.winner];
}

// Returns a new picks map with downstream slots invalidated when their candidates
// no longer include the saved winner.
export function cascade(picks: PicksMap, real?: RealTeamsMap): PicksMap {
  let next: PicksMap = { ...picks };
  let changed = true;
  while (changed) {
    changed = false;
    for (const s of SLOTS) {
      if (s.id.startsWith("R32-") || s.id.startsWith("R16-")) continue;
      const cur = next[s.id]?.winner;
      if (!cur) continue;
      const cands = candidates(s.id, next, real);
      // Conservative: skip slots whose feeders aren't all well-defined.
      if (cands.some((c) => c === undefined)) continue;
      if (!cands.includes(cur)) {
        const { [s.id]: _drop, ...rest } = next;
        next = rest;
        changed = true;
      }
    }
  }
  return next;
}
