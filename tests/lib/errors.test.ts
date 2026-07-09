import { expect, test } from "vitest";
import { ConvexError } from "convex/values";
import { errorMessage } from "../../lib/errors";

test("errorMessage returns ConvexError string data verbatim", () => {
  expect(errorMessage(new ConvexError("NAME_TAKEN"), "fallback")).toBe("NAME_TAKEN");
  expect(
    errorMessage(new ConvexError("R16-1 is locked — kickoff has passed."), "fallback"),
  ).toBe("R16-1 is locked — kickoff has passed.");
});

test("errorMessage falls back for plain Errors (redacted on prod) and non-errors", () => {
  expect(errorMessage(new Error("internal detail"), "Something went wrong.")).toBe(
    "Something went wrong.",
  );
  expect(errorMessage("boom", "Something went wrong.")).toBe("Something went wrong.");
  expect(errorMessage(undefined, "Something went wrong.")).toBe("Something went wrong.");
});

test("errorMessage falls back for ConvexError with non-string data", () => {
  expect(errorMessage(new ConvexError({ code: 1 }), "fallback")).toBe("fallback");
});
