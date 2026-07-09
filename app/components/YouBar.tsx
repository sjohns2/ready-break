"use client";

import { motion } from "framer-motion";
import { hexToRgba } from "@/lib/players";

type YouBarTheme = "Ink" | "Accent" | "Light";

type Props = {
  rank: number;
  firstName: string;
  initials: string;
  points: number;
  accentColor?: string;
  theme?: YouBarTheme;
};

// Themed treatment of the pinned "Your standing" bar. Mirrors the handoff's
// youBarTheme() config surface: Ink (dark, default), Accent (accent-filled),
// or Light (white outlined).
function themeTokens(theme: YouBarTheme, A: string) {
  if (theme === "Accent") {
    return {
      bg: A,
      border: "none",
      shadow: `0 12px 26px ${hexToRgba(A, 0.34)}`,
      rankColor: "rgba(255,255,255,.92)",
      avatarBg: "rgba(255,255,255,.22)",
      avatarText: "#fff",
      avatarBorder: "2px solid rgba(255,255,255,.55)",
      textColor: "#fff",
      ptsLabel: "rgba(255,255,255,.6)",
    };
  }
  if (theme === "Light") {
    return {
      bg: "var(--card)",
      border: `2px solid ${A}`,
      shadow: "0 8px 22px rgba(31,41,55,.10)",
      rankColor: A,
      avatarBg: A,
      avatarText: "#fff",
      avatarBorder: "none",
      textColor: "var(--foreground)",
      ptsLabel: "var(--fg-faint)",
    };
  }
  return {
    bg: "var(--hero)",
    border: "none",
    shadow: "0 12px 26px rgba(31,41,55,.30)",
    rankColor: "var(--amber)",
    avatarBg: A,
    avatarText: "#fff",
    avatarBorder: "2px solid rgba(255,255,255,.25)",
    textColor: "#fff",
    ptsLabel: "rgba(255,255,255,.45)",
  };
}

export function YouBar({
  rank,
  firstName,
  initials,
  points,
  accentColor = "#FF5A5F",
  theme = "Ink",
}: Props) {
  const t = themeTokens(theme, accentColor);

  return (
    <div className="sticky bottom-0 -mt-3.5 flex-shrink-0 rounded-t-[24px] bg-gradient-to-b from-transparent via-background/85 to-background px-4 pb-4 pt-[22px]">
      <div className="mb-2.5 flex items-center gap-2.5">
        <span className="h-px flex-1 bg-gradient-to-r from-transparent to-muted-foreground/35" />
        <span className="font-display text-[9px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
          Your standing
        </span>
        <span className="h-px flex-1 bg-gradient-to-r from-muted-foreground/35 to-transparent" />
      </div>
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.2, 0.75, 0.2, 1] }}
        className="flex items-center gap-3 rounded-[18px] px-3.5 py-3"
        style={{ background: t.bg, border: t.border, boxShadow: t.shadow }}
      >
        <div
          className="w-[26px] flex-shrink-0 text-center font-display text-base font-bold"
          style={{ color: t.rankColor }}
        >
          {rank}
        </div>
        <div
          className="flex h-[38px] w-[38px] flex-shrink-0 items-center justify-center rounded-full font-display text-[13px] font-bold"
          style={{
            background: t.avatarBg,
            color: t.avatarText,
            border: t.avatarBorder,
          }}
        >
          {initials}
        </div>
        <div className="flex-1">
          <div
            className="font-display text-sm font-semibold leading-none"
            style={{ color: t.textColor }}
          >
            You · {firstName}
          </div>
        </div>
        <div className="text-right">
          <div
            className="font-display text-lg font-bold leading-none"
            style={{ color: t.textColor }}
          >
            {points}
          </div>
          <div
            className="text-[9px] font-bold tracking-[0.05em]"
            style={{ color: t.ptsLabel }}
          >
            PTS
          </div>
        </div>
      </motion.div>
    </div>
  );
}
