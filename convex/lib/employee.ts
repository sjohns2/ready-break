// Employee IDs are matched case-insensitively and whitespace-tolerantly:
// what a manager types into the roster and what the employee types at the
// sign-in screen both normalize to the same key.
export function normalizeCode(code: string): string {
  return code.trim().toUpperCase();
}
