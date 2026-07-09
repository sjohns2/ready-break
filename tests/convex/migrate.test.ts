import { test, expect } from "vitest";
import {
  migrateContestant,
  migratePick,
  migrateResult,
} from "../../convex/lib/migrate";

test("migrateContestant strips bracketType and adds sentinel pinHash if missing", () => {
  const out = migrateContestant(
    { firstName: "A", lastName: "B", bracketType: "advanced", submitted: false },
    "sentinel-pinhash",
  );
  expect((out as Record<string, unknown>).bracketType).toBeUndefined();
  expect(out.pinHash).toBe("sentinel-pinhash");
  expect(out.firstName).toBe("A");
  expect(out.submitted).toBe(false);
});

test("migratePick renames method → result and defaults mode to 'simple'", () => {
  const out = migratePick({ slot: "R16-1", winner: "ARG", method: "FT" });
  expect(out.result).toBe("FT");
  expect((out as Record<string, unknown>).method).toBeUndefined();
  expect(out.mode).toBe("simple");
});

test("migrateResult renames method → result", () => {
  const out = migrateResult({ slot: "R16-1", method: "PK" });
  expect(out.result).toBe("PK");
  expect((out as Record<string, unknown>).method).toBeUndefined();
});
