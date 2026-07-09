import { ConvexError } from "convex/values";

// Convex redacts plain `Error` messages on prod deployments — only
// `ConvexError.data` reaches the client. Every user-facing backend throw
// uses `ConvexError` with the message as string data (see convex/access.ts,
// convex/picks.ts, convex/admin.ts), so that's the one place to read from;
// anything else (network failures, internal errors) gets the fallback copy.
export function errorMessage(e: unknown, fallback: string): string {
  if (e instanceof ConvexError && typeof e.data === "string") return e.data;
  return fallback;
}
