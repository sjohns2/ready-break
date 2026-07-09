import { test, expect, describe } from "vitest";
import { hashPin, verifyPin } from "../../convex/lib/crypto";

describe("hashPin / verifyPin", () => {
  test("hashPin produces a self-describing string with pbkdf2 prefix", async () => {
    const h = await hashPin("1234");
    expect(h.startsWith("pbkdf2$")).toBe(true);
    expect(h.split("$")).toHaveLength(4);
  });

  test("verifyPin roundtrips with the correct plain", async () => {
    const h = await hashPin("5678");
    expect(await verifyPin("5678", h)).toBe(true);
  });

  test("verifyPin rejects a wrong plain", async () => {
    const h = await hashPin("5678");
    expect(await verifyPin("1111", h)).toBe(false);
  });

  test("two hashes of the same plain differ (per-call salt)", async () => {
    const a = await hashPin("0000");
    const b = await hashPin("0000");
    expect(a).not.toBe(b);
    expect(await verifyPin("0000", a)).toBe(true);
    expect(await verifyPin("0000", b)).toBe(true);
  });

  test("verifyPin handles a malformed stored value gracefully", async () => {
    expect(await verifyPin("1234", "garbage")).toBe(false);
    expect(await verifyPin("1234", "")).toBe(false);
  });
});
