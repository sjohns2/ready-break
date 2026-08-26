"use client";

// The Board — scene components (ported from the design project's
// components/scene): the painted backgrounds, the typographic wordmark, and
// the big-screen presentation frame.

import React, { type CSSProperties, type ReactNode, useState } from "react";
import { useTheme } from "next-themes";
import { Badge } from "./core";
import { LetterTile, TileDots } from "./pieces";

export const BOARD_THEMES = [
  { id: "aurora", label: "Aurora" },
  { id: "starry-night", label: "Starry" },
  { id: "sunny-beach", label: "Beach" },
] as const;

export type BoardTheme = (typeof BOARD_THEMES)[number]["id"];

const DECOR: Record<BoardTheme, ReactNode> = {
  aurora: (
    <>
      <div style={{ position: "absolute", top: -40, left: -60, width: 320, height: 220, background: "linear-gradient(115deg, var(--scene-ribbon-1), transparent 70%)", filter: "blur(26px)", transform: "rotate(-12deg)" }} />
      <div style={{ position: "absolute", top: 30, right: -80, width: 300, height: 180, background: "linear-gradient(250deg, var(--scene-ribbon-2), transparent 70%)", filter: "blur(30px)", transform: "rotate(8deg)" }} />
      {([[120, "6%", 0.9], [60, "44%", 0.8], [170, "78%", 0.7], [340, "9%", 0.5], [420, "80%", 0.6], [520, "38%", 0.4]] as const).map(([top, left, op], i) => (
        <div key={i} style={{ position: "absolute", top, left, width: 2.5, height: 2.5, borderRadius: "50%", background: "#fff", opacity: op, boxShadow: "0 0 5px #fff" }} />
      ))}
    </>
  ),
  "starry-night": (
    <>
      <div style={{ position: "absolute", top: -30, right: -30, width: 180, height: 180, borderRadius: "50%", background: "radial-gradient(circle, var(--scene-moon-glow), transparent 70%)" }} />
      <div style={{ position: "absolute", top: 34, right: 34, width: 34, height: 34, borderRadius: "50%", background: "var(--scene-moon)", boxShadow: "0 0 22px var(--scene-moon-glow)" }} />
      <div style={{ position: "absolute", top: 44, right: 40, width: 24, height: 24, borderRadius: "50%", background: "var(--scene-bg)", opacity: 0.25 }} />
      {([[100, "7%", 9, "#f5c84c", 1], [64, "35%", 7, "#fff", 0.8], [150, "72%", 6, "#fff", 0.6], [330, "6%", 7, "#fff", 0.5], [470, "85%", 8, "#f5c84c", 0.7], [560, "40%", 6, "#fff", 0.45]] as const).map(([top, left, size, color, op], i) => (
        <div key={i} style={{ position: "absolute", top, left, color, fontSize: size, opacity: op }}>✦</div>
      ))}
    </>
  ),
  "sunny-beach": (
    <>
      <div style={{ position: "absolute", top: -26, right: -26, width: 150, height: 150, borderRadius: "50%", background: "radial-gradient(circle, var(--scene-sun-glow), transparent 72%)" }} />
      <div style={{ position: "absolute", top: 22, right: 22, width: 44, height: 44, borderRadius: "50%", background: "var(--scene-sun)", boxShadow: "0 0 24px var(--scene-sun-glow)" }} />
      <div style={{ position: "absolute", top: 96, left: 20, width: 36, height: 10, borderRadius: 6, background: "#fff", opacity: 0.75 }} />
      <div style={{ position: "absolute", top: 90, left: 44, width: 44, height: 12, borderRadius: 7, background: "#fff", opacity: 0.9 }} />
      <div style={{ position: "absolute", top: 150, right: 60, width: 30, height: 9, borderRadius: 5, background: "#fff", opacity: 0.6 }} />
    </>
  ),
};

/** Themed scene background: paints --scene-bg + the theme's decorations, sets data-theme, renders children on top. */
export function BoardScene({
  theme = "aurora",
  children,
  style,
}: {
  theme?: BoardTheme;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div data-theme={theme} style={{
      position: "relative",
      overflow: "hidden",
      background: "var(--scene-bg)",
      fontFamily: "var(--font-display)",
      ...style,
    }}>
      {DECOR[theme] || DECOR.aurora}
      <div style={{ position: "relative" }}>{children}</div>
    </div>
  );
}

/**
 * App wrapper around BoardScene that follows the next-themes selection
 * (persisted per device) instead of a hardcoded theme prop.
 */
export function AppScene({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  const { theme } = useTheme();
  const active = (BOARD_THEMES.some((t) => t.id === theme) ? theme : "aurora") as BoardTheme;
  return <BoardScene theme={active} style={{ minHeight: "100vh", ...style }}>{children}</BoardScene>;
}

/** The mockups' theme switcher chips (Aurora / Starry / Beach), wired to next-themes. */
export function ThemeSwitcher({ style }: { style?: CSSProperties }) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  React.useEffect(() => setMounted(true), []);
  if (!mounted) return null;
  const active = BOARD_THEMES.some((t) => t.id === theme) ? theme : "aurora";
  return (
    <div role="group" aria-label="Theme" style={{ display: "flex", gap: 6, ...style }}>
      {BOARD_THEMES.map((t) => (
        <button
          key={t.id}
          type="button"
          onClick={() => setTheme(t.id)}
          aria-pressed={active === t.id}
          style={{
            font: "var(--text-badge)", fontFamily: "var(--font-display)", textTransform: "uppercase", cursor: "pointer",
            padding: "6px 12px", borderRadius: "var(--radius-pill)",
            background: active === t.id ? "var(--paper)" : "rgba(255,255,255,0.1)",
            color: active === t.id ? "var(--ink-on-paper)" : "var(--text-on-scene)",
            border: active === t.id ? "var(--border-chip)" : "1.5px solid rgba(255,255,255,0.3)",
          }}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** Typographic wordmark: R + B letter tiles + "Ready? Break!". There is no drawn logo. */
export function Wordmark({
  compact = false,
  on = "scene",
  style,
}: {
  compact?: boolean;
  on?: "scene" | "paper";
  style?: CSSProperties;
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4, ...style }}>
      <LetterTile letter="R" accent="a" size={24} />
      <LetterTile letter="B" accent="b" size={24} />
      {!compact && (
        <span style={{
          font: "var(--text-wordmark)", fontFamily: "var(--font-display)",
          color: on === "scene" ? "var(--text-on-scene)" : "var(--ink-on-paper)",
          marginLeft: 5,
        }}>
          Ready? Break!
        </span>
      )}
    </div>
  );
}

function NavTile({
  children,
  onClick,
  disabled,
  label,
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  label?: string;
}) {
  const [pressed, setPressed] = useState(false);
  const tappable = !!onClick && !disabled;
  return (
    <button
      onClick={tappable ? onClick : undefined}
      onPointerDown={() => tappable && setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      aria-label={label}
      style={{
        width: 34, height: 34, flex: "none",
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        background: "var(--paper-2)",
        color: "var(--ink-on-paper)",
        border: "var(--border-chip)",
        borderRadius: "var(--radius-tile-sm)",
        boxShadow: pressed ? "none" : "var(--shadow-chip)",
        transform: pressed ? "translate(1px, 1px)" : "none",
        transition: "transform 120ms ease-out",
        font: "700 15px var(--font-display)",
        opacity: disabled ? 0.4 : 1,
        cursor: tappable ? "pointer" : "default",
      }}
    >
      {children}
    </button>
  );
}

/** Big-screen presentation frame: paper piece around a 16:9 slide well, with title, file-type badge, page tiles, and prev/next. Slide content (PDF/PPT page render, iframe, image) goes in children. */
export function PresentationFrame({
  kicker = "MORNING HUDDLE",
  title,
  fileType,
  page = 1,
  pageCount = 1,
  onPrev,
  onNext,
  presenter,
  children,
  style,
}: {
  kicker?: string;
  title: ReactNode;
  fileType?: string;
  page?: number;
  pageCount?: number;
  onPrev?: () => void;
  onNext?: () => void;
  presenter?: string;
  children?: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <div style={{
      background: "var(--paper)",
      border: "var(--border-piece)",
      borderRadius: "var(--radius-card)",
      boxShadow: "var(--shadow-card)",
      padding: 14,
      color: "var(--ink-on-paper)",
      fontFamily: "var(--font-display)",
      display: "flex", flexDirection: "column", gap: 10,
      ...style,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <Badge variant="live">{kicker}</Badge>
        <span style={{ font: "var(--text-title)", flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{title}</span>
        {fileType && <Badge variant="chip">{fileType}</Badge>}
      </div>
      <div style={{
        aspectRatio: "16 / 9",
        background: "var(--paper-2)",
        border: "var(--border-row)",
        borderRadius: "var(--radius-row)",
        overflow: "hidden",
        display: "grid",
        placeItems: "stretch",
      }}>
        {children || (
          <div style={{ display: "grid", placeItems: "center", font: "var(--text-sub)", color: "var(--text-muted)" }}>
            drop a PDF or PowerPoint to present 📄
          </div>
        )}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <NavTile label="Previous slide" onClick={onPrev} disabled={page <= 1}>←</NavTile>
        <NavTile label="Next slide" onClick={onNext} disabled={page >= pageCount}>→</NavTile>
        <TileDots total={pageCount} filled={page} showCount={false} />
        {presenter && (
          <span style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginLeft: "auto", whiteSpace: "nowrap" }}>
            {presenter}
          </span>
        )}
      </div>
    </div>
  );
}
