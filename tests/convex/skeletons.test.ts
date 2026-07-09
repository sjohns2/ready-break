import { test, expect } from "vitest";

// Phase 05 retired both Phase-01 skeleton stubs:
//   - assertAdmin was implemented in Phase 03 (full coverage in tests/convex/admin.test.ts).
//   - pickPoints was implemented in Phase 05 (full coverage in tests/convex/scoring.test.ts).
//
// This file exists solely so older test-runner configs (which may glob for it) don't
// fail. It contains a single trivially-true assertion as a placeholder.

test("phase-01 skeleton stubs retired — real coverage lives in admin.test.ts + scoring.test.ts", () => {
  expect(true).toBe(true);
});
