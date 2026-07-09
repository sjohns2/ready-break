import { test, expectTypeOf } from "vitest";
import type { Infer } from "convex/values";
import { modeValidator, resultValidator } from "../../convex/lib/validators";

test("modeValidator narrows to 'simple' | 'advanced'", () => {
  expectTypeOf<Infer<typeof modeValidator>>().toEqualTypeOf<"simple" | "advanced">();
});

test("resultValidator narrows to 'FT' | 'AET' | 'PK'", () => {
  expectTypeOf<Infer<typeof resultValidator>>().toEqualTypeOf<"FT" | "AET" | "PK">();
});
