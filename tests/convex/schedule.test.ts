import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  KICKOFFS,
  kickoffAt,
  matchIsLocked,
  nextKickoffAfter,
  JOIN_CLOSES_AT,
} from "../../convex/lib/schedule";
import { SLOTS } from "../../convex/lib/bracket";

const R16_2_KICKOFF = Date.UTC(2026, 6, 4, 17); // Canada–Morocco
const FINAL_KICKOFF = Date.UTC(2026, 6, 19, 19);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("KICKOFFS covers exactly the 16 non-R32 slots", () => {
  const nonR32 = SLOTS.filter((s) => s.round !== "R32").map((s) => s.id);
  expect(Object.keys(KICKOFFS).sort()).toEqual([...nonR32].sort());
  expect(nonR32).toHaveLength(16);
});

test("KICKOFFS are ordered sanely: feeders kick off before the match they feed", () => {
  for (const s of SLOTS) {
    if (s.round === "R32" || !s.feeds) continue;
    expect(KICKOFFS[s.id]).toBeLessThan(KICKOFFS[s.feeds]);
  }
  // Bronze before Final, and Final is the last kickoff of all.
  expect(KICKOFFS["BM"]).toBeLessThan(KICKOFFS["F"]);
  for (const at of Object.values(KICKOFFS)) {
    expect(at).toBeLessThanOrEqual(KICKOFFS["F"]);
  }
});

test("anchor values: R16-2 matches the legacy first-kickoff lock; F sets JOIN_CLOSES_AT", () => {
  expect(KICKOFFS["R16-2"]).toBe(R16_2_KICKOFF);
  expect(KICKOFFS["F"]).toBe(FINAL_KICKOFF);
  expect(JOIN_CLOSES_AT).toBe(FINAL_KICKOFF);
  expect(kickoffAt("R16-2")).toBe(R16_2_KICKOFF);
  expect(kickoffAt("R32-1")).toBeNull();
  expect(kickoffAt("NOPE")).toBeNull();
});

test("a match unlocks strictly before its kickoff and locks at it", () => {
  const s = {};
  expect(matchIsLocked("R16-2", s, R16_2_KICKOFF - 1)).toBe(false);
  expect(matchIsLocked("R16-2", s, R16_2_KICKOFF)).toBe(true);
  expect(matchIsLocked("R16-2", s, R16_2_KICKOFF + 1)).toBe(true);
});

test("manual r16Locked force-locks every non-R32 slot regardless of kickoff", () => {
  const before = Date.UTC(2026, 6, 1);
  for (const id of ["R16-8", "QF-1", "SF-2", "BM", "F"]) {
    expect(matchIsLocked(id, { r16Locked: true }, before)).toBe(true);
    expect(matchIsLocked(id, {}, before)).toBe(false);
  }
});

test("R32 slots lock via the manual switch only", () => {
  const anytime = Date.UTC(2026, 6, 10);
  expect(matchIsLocked("R32-1", {}, anytime)).toBe(false);
  expect(matchIsLocked("R32-1", { r32Locked: true }, anytime)).toBe(true);
  // r16Locked does not touch R32.
  expect(matchIsLocked("R32-1", { r16Locked: true }, anytime)).toBe(false);
});

test("null settings and unknown slots fail safe", () => {
  const before = Date.UTC(2026, 6, 1);
  // Null settings: kickoff still governs.
  expect(matchIsLocked("R16-2", null, before)).toBe(false);
  expect(matchIsLocked("R16-2", undefined, R16_2_KICKOFF)).toBe(true);
  // Unknown non-R32 slot: fail-closed.
  expect(matchIsLocked("QF-9", {}, before)).toBe(true);
});

test("nextKickoffAfter finds the next future kickoff, or null after the Final", () => {
  const justBeforeBrazil = Date.UTC(2026, 6, 5, 19, 59);
  expect(nextKickoffAfter(justBeforeBrazil)).toEqual({
    slotId: "R16-5",
    at: Date.UTC(2026, 6, 5, 20),
  });
  expect(nextKickoffAfter(FINAL_KICKOFF)).toBeNull();
  expect(nextKickoffAfter(FINAL_KICKOFF - 1)).toEqual({
    slotId: "F",
    at: FINAL_KICKOFF,
  });
});
