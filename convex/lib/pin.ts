// Temp-PIN helpers for the admin PIN-reset flow (2026-07 spec).
// generateTempPin is crypto-random; the ~0.0002% modulo bias over 10k
// buckets is irrelevant at friends-pool scale.

export function generateTempPin(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 10_000;
  return n.toString().padStart(4, "0");
}

export function isFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}
