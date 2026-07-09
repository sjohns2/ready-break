import { expect, test } from "vitest";
import { generateTempPin, isFourDigitPin } from "../../convex/lib/pin";

test("generateTempPin always returns a zero-padded 4-digit string", () => {
  for (let i = 0; i < 200; i++) {
    expect(generateTempPin()).toMatch(/^\d{4}$/);
  }
});

test("generateTempPin varies across calls", () => {
  const pins = new Set(Array.from({ length: 50 }, () => generateTempPin()));
  expect(pins.size).toBeGreaterThan(1);
});

test("isFourDigitPin accepts exactly four digits", () => {
  expect(isFourDigitPin("0042")).toBe(true);
  expect(isFourDigitPin("9999")).toBe(true);
  expect(isFourDigitPin("123")).toBe(false);
  expect(isFourDigitPin("12345")).toBe(false);
  expect(isFourDigitPin("12a4")).toBe(false);
  expect(isFourDigitPin("")).toBe(false);
});
