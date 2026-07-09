// Small presentation helpers shared by the dashboard + leaderboard playful UI.
// Kept framework-agnostic (no React) so any surface can derive a player's
// initials and a stable avatar color from their name.

// Palette lifted from the 1c "Playful" design handoff — the per-player avatar
// colors. Coral (#FF5A5F) is deliberately excluded: it is the reserved "you"
// identity color applied separately to the current player.
const AVATAR_PALETTE = [
  "#0EA5E9",
  "#8B5CF6",
  "#14B8A6",
  "#F97316",
  "#EC4899",
  "#10B981",
  "#6366F1",
  "#F59E0B",
] as const;

/** First+last initial (falls back to the first two letters of a single name). */
export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Deterministic avatar color for a name, drawn from the design palette. */
export function avatarColorOf(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) {
    h = (h << 5) - h + name.charCodeAt(i);
    h |= 0;
  }
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}

/** hex (#rgb or #rrggbb) → rgba() string. Mirrors the handoff's helper. */
export function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}
