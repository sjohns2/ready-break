// PBKDF2-SHA-256 PIN/password hashing per ADR 0002 + ADR 0005.
// Stored format:  pbkdf2$<iter>$<base64-salt>$<base64-hash>

const DEFAULT_ITERATIONS = 100_000;

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function fromBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

async function pbkdf2Hex(plain: string, salt: Uint8Array, iterations: number): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(plain) as BufferSource,
    { name: "PBKDF2" },
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    key,
    256,
  );
  return toBase64(new Uint8Array(bits));
}

export async function hashPin(plain: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2Hex(plain, salt, DEFAULT_ITERATIONS);
  return `pbkdf2$${DEFAULT_ITERATIONS}$${toBase64(salt)}$${hash}`;
}

export async function verifyPin(plain: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4) return false;
  const [algo, iterStr, saltB64, hashB64] = parts;
  if (algo !== "pbkdf2") return false;
  const iter = Number(iterStr);
  if (!Number.isInteger(iter) || iter <= 0) return false;
  let salt: Uint8Array;
  try {
    salt = fromBase64(saltB64);
  } catch {
    return false;
  }
  const expected = await pbkdf2Hex(plain, salt, iter);
  return constantTimeEqual(expected, hashB64);
}
