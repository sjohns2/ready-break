// Official 2026 WC knockout kickoff times (UTC), keyed by app slot id.
// Framework-free like bracket.ts: imported by both Convex and Next.
// Source: Wikipedia "2026 FIFA World Cup knockout stage", mapped to slots via
// the seeded results teams (R16) and the wiki bracket tree (QF/SF/BM/F).
// R32 (unscored tutorial) intentionally has NO entries — it is governed by
// the manual r32Locked switch alone.
// Per-match locking spec: docs/superpowers/specs/2026-07-04-per-match-locking-design.md

import { slotById } from "./bracket";

export const KICKOFFS: Record<string, number> = {
  "R16-1": Date.UTC(2026, 6, 4, 21),  // Paraguay 0–1 France (wiki 90)
  "R16-2": Date.UTC(2026, 6, 4, 17),  // Canada 0–3 Morocco (wiki 89)
  "R16-3": Date.UTC(2026, 6, 6, 19),  // Portugal 0–1 Spain (wiki 93)
  "R16-4": Date.UTC(2026, 6, 7, 0),   // USA 1–4 Belgium (wiki 94)
  "R16-5": Date.UTC(2026, 6, 5, 20),  // Brazil 1–2 Norway (wiki 91)
  "R16-6": Date.UTC(2026, 6, 6, 0),   // Mexico 2–3 England (wiki 92)
  "R16-7": Date.UTC(2026, 6, 7, 16),  // Argentina 3–2 Egypt (wiki 95)
  "R16-8": Date.UTC(2026, 6, 7, 20),  // Switzerland 0–0, 4–3p Colombia (wiki 96)
  "QF-1":  Date.UTC(2026, 6, 9, 20),  // France–Morocco (wiki 97)
  "QF-2":  Date.UTC(2026, 6, 10, 19), // Spain–Belgium (wiki 98)
  "QF-3":  Date.UTC(2026, 6, 11, 21), // Norway–England (wiki 99)
  "QF-4":  Date.UTC(2026, 6, 12, 1),  // Argentina–Switzerland (wiki 100)
  "SF-1":  Date.UTC(2026, 6, 14, 19), // winners QF-1/QF-2 (wiki 101)
  "SF-2":  Date.UTC(2026, 6, 15, 19), // winners QF-3/QF-4 (wiki 102)
  "BM":    Date.UTC(2026, 6, 18, 21), // losers SF-1/SF-2
  "F":     Date.UTC(2026, 6, 19, 19), // winners SF-1/SF-2
};

export const JOIN_CLOSES_AT = KICKOFFS["F"];

export function kickoffAt(slotId: string): number | null {
  return KICKOFFS[slotId] ?? null;
}

/**
 * The one lock rule. A slot is locked when:
 *  - R32: the manual r32Locked switch is on (tutorial round, no kickoffs);
 *  - otherwise: its kickoff has passed, OR the manual r16Locked emergency
 *    switch is on, OR it has no known kickoff (fail-closed).
 * The legacy r32LockAt/r16LockAt timestamps are intentionally NOT consulted.
 */
export function matchIsLocked(
  slotId: string,
  settings: { r32Locked?: boolean; r16Locked?: boolean } | null | undefined,
  now: number,
): boolean {
  if (slotById(slotId)?.round === "R32") return !!settings?.r32Locked;
  if (settings?.r16Locked) return true;
  const at = KICKOFFS[slotId];
  if (at == null) return true; // unknown non-R32 slot: fail closed
  return now >= at;
}

export function nextKickoffAfter(
  now: number,
): { slotId: string; at: number } | null {
  let best: { slotId: string; at: number } | null = null;
  for (const [slotId, at] of Object.entries(KICKOFFS)) {
    if (at > now && (best === null || at < best.at)) best = { slotId, at };
  }
  return best;
}

// Shared ET formatter for lock times ("Tue, 7/7, 12:00 PM ET").
export function formatKickoffET(ms: number): string {
  return (
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      weekday: "short",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(ms)) + " ET"
  );
}
