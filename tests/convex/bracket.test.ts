import { test, expect } from "vitest";
import { SLOTS, feederSlots, slotById, ADV_PK_SCORE_BONUS } from "../../convex/lib/bracket";

test("BM slot exists and is round 'BM'", () => {
  const bm = SLOTS.find((s) => s.id === "BM");
  expect(bm).toBeDefined();
  expect(bm!.round).toBe("BM");
  expect(bm!.label).toMatch(/3rd/i);
});

test("SF-1 and SF-2 carry loserFeeds to BM", () => {
  expect(slotById("SF-1")!.loserFeeds).toBe("BM");
  expect(slotById("SF-2")!.loserFeeds).toBe("BM");
});

test("feederSlots('BM') returns ['SF-1', 'SF-2']", () => {
  expect(feederSlots("BM")).toEqual(["SF-1", "SF-2"]);
});

test("ADV_PK_SCORE_BONUS is 3", () => {
  expect(ADV_PK_SCORE_BONUS).toBe(3);
});

test("ROUND_POINTS no longer exported", async () => {
  const mod = await import("../../convex/lib/bracket");
  expect((mod as Record<string, unknown>).ROUND_POINTS).toBeUndefined();
});
