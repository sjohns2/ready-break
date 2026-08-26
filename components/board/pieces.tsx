"use client";

// The Board — paper pieces (ported from the design project's components/pieces).

import React, { useState, type CSSProperties, type ReactNode } from "react";
import { Badge } from "./core";

export type TileAccent = 1 | 2 | 3 | "a" | "b" | "primary";

/** Letter tile: the brand's icon. A colored square with one bold character. */
export function LetterTile({
  letter,
  accent = 1,
  size = 34,
  style,
}: {
  letter: ReactNode;
  accent?: TileAccent;
  size?: number;
  style?: CSSProperties;
}) {
  const bg = accent === "a" ? "var(--tile-a-bg)" : accent === "b" ? "var(--tile-b-bg)"
    : accent === "primary" ? "var(--primary)" : `var(--accent-${accent})`;
  const color = accent === "a" ? "var(--tile-a-text)" : accent === "b" ? "var(--tile-b-text)"
    : accent === "primary" ? "var(--on-primary)" : `var(--on-accent-${accent})`;
  return (
    <span style={{
      width: size, height: size, flex: "none",
      background: bg, color,
      border: "var(--border-row)",
      borderRadius: size <= 26 ? "var(--radius-tile-sm)" : "var(--radius-tile)",
      display: "inline-flex", alignItems: "center", justifyContent: "center",
      font: `700 ${Math.round(size * 0.44)}px var(--font-display)`,
      boxShadow: size <= 26 ? "var(--shadow-chip)" : "none",
      ...style,
    }}>
      {letter}
    </span>
  );
}

/** The paper game piece: near-white card, ink border, hard offset shadow. */
export function PaperCard({
  children,
  size = "hero",
  interactive = false,
  style,
  onClick,
}: {
  children: ReactNode;
  size?: "hero" | "row";
  interactive?: boolean;
  style?: CSSProperties;
  onClick?: () => void;
}) {
  const [hover, setHover] = useState(false);
  const isHero = size === "hero";
  const lift = interactive && hover;
  const clickable = !!onClick;
  return (
    <div
      onClick={onClick}
      // Clickable pieces are keyboard pieces: tab to them, Enter/Space presses.
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      style={{
        background: "var(--paper)",
        border: isHero ? "var(--border-piece)" : "var(--border-row)",
        borderRadius: isHero ? "var(--radius-card)" : "var(--radius-row)",
        boxShadow: lift
          ? (isHero ? "6px 6px 0 var(--shadow-color)" : "4px 4px 0 var(--shadow-color)")
          : (isHero ? "var(--shadow-card)" : "var(--shadow-row)"),
        transform: lift ? "translate(-1px, -1px)" : "none",
        transition: "transform 150ms ease-out, box-shadow 150ms ease-out",
        padding: isHero ? "16px" : "11px 13px",
        cursor: interactive || clickable ? "pointer" : "default",
        color: "var(--ink-on-paper)",
        fontFamily: "var(--font-display)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Progress as game tiles, never bars. Filled dots use the theme dot color. */
export function TileDots({
  total,
  filled,
  showCount = true,
  label,
  style,
}: {
  total: number;
  filled: number;
  showCount?: boolean;
  /** Screen-reader description; defaults to "X of Y". */
  label?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      role="img"
      aria-label={label ?? `${filled} of ${total}`}
      style={{ display: "flex", alignItems: "center", gap: 4, flexWrap: "wrap", ...style }}
    >
      {Array.from({ length: total }).map((_, i) => (
        <span key={i} aria-hidden="true" style={{
          width: 11, height: 11, borderRadius: 3,
          background: i < filled ? "var(--dots)" : "var(--paper)",
          border: "var(--border-chip)",
          transition: "background 200ms ease-out",
        }} />
      ))}
      {showCount && (
        <span aria-hidden="true" style={{ font: "var(--text-badge)", fontFamily: "var(--font-display)", color: "var(--text-muted)", marginLeft: 4, fontVariantNumeric: "tabular-nums" }}>
          {filled}/{total}
        </span>
      )}
    </div>
  );
}

/** Announcement list row: letter tile + title/sub + trailing NEW badge or chevron. */
export function AnnouncementRow({
  letter,
  accent = 1,
  title,
  sub,
  trailing = "chevron",
  onClick,
  style,
}: {
  letter: ReactNode;
  accent?: TileAccent;
  title: ReactNode;
  sub?: ReactNode;
  trailing?: "chevron" | "new" | "none";
  onClick?: () => void;
  style?: CSSProperties;
}) {
  const [hover, setHover] = useState(false);
  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      style={{
        display: "flex", alignItems: "center", gap: 12,
        background: "var(--paper)",
        border: "var(--border-row)",
        borderRadius: "var(--radius-row)",
        boxShadow: hover ? "4px 4px 0 var(--shadow-color)" : "var(--shadow-row)",
        transform: hover ? "translate(-1px, -1px)" : "none",
        transition: "transform 150ms ease-out, box-shadow 150ms ease-out",
        padding: "11px 13px",
        cursor: onClick ? "pointer" : "default",
        ...style,
      }}
    >
      <LetterTile letter={letter} accent={accent} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ font: "var(--text-title)", fontFamily: "var(--font-display)", color: "var(--ink-on-paper)" }}>{title}</div>
        {sub && <div style={{ font: "var(--text-sub)", fontFamily: "var(--font-display)", color: "var(--text-muted)" }}>{sub}</div>}
      </div>
      {trailing === "new" && <Badge variant="new">NEW</Badge>}
      {trailing === "chevron" && <span style={{ color: "var(--text-muted)", font: "700 16px var(--font-display)" }}>›</span>}
    </div>
  );
}

/** Full-color slab piece. social = shoutouts/recognition; feature = games promo. */
export function Slab({
  variant = "social",
  children,
  style,
}: {
  variant?: "social" | "feature";
  children: ReactNode;
  style?: CSSProperties;
}) {
  const isSocial = variant === "social";
  return (
    <div style={{
      background: isSocial ? "var(--slab-social-bg)" : "var(--slab-feature-bg)",
      color: isSocial ? "var(--slab-social-text)" : "var(--slab-feature-title)",
      border: "var(--border-piece)",
      borderRadius: "var(--radius-slab)",
      boxShadow: "var(--shadow-card)",
      padding: "13px 14px",
      fontFamily: "var(--font-display)",
      ...style,
    }}>
      {children}
    </div>
  );
}

/** Attribution chip inside a social slab ("MIA K."). Clickable chips (the
    clap) render as real buttons with a finger-sized hit area. */
export function SlabChip({
  children,
  inverted = false,
  style,
  onClick,
  ariaLabel,
  ariaPressed,
  disabled = false,
}: {
  children: ReactNode;
  inverted?: boolean;
  style?: CSSProperties;
  onClick?: () => void;
  ariaLabel?: string;
  ariaPressed?: boolean;
  disabled?: boolean;
}) {
  const shared: CSSProperties = {
    display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 4,
    font: "var(--text-badge)", fontFamily: "var(--font-display)",
    textTransform: "uppercase",
    background: inverted ? "var(--slab-social-chip-bg)" : "var(--paper)",
    color: inverted ? "var(--slab-social-chip-text)" : "var(--ink-on-paper)",
    border: "var(--border-chip)",
    borderRadius: inverted ? "var(--radius-pill)" : "var(--radius-tile-sm)",
    padding: inverted ? "3px 9px" : "2px 8px",
    ...style,
  };
  if (onClick || disabled) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-pressed={ariaPressed}
        style={{
          ...shared,
          // Same visual chip, but a tappable one gets a real hit area.
          minHeight: 36,
          padding: inverted ? "6px 13px" : "6px 12px",
          cursor: disabled ? "default" : "pointer",
          opacity: disabled ? 0.8 : 1,
        }}
      >
        {children}
      </button>
    );
  }
  return <span style={shared}>{children}</span>;
}

/** Manager-approved recognition card: avatar tile, name, award badge, verbatim quote, attribution, claps. */
export function ShoutoutCard({
  name,
  initials,
  accent = 2,
  award,
  quote,
  from,
  meta,
  claps,
  onClap,
  style,
}: {
  name: string;
  initials?: string;
  accent?: 1 | 2 | 3;
  award?: string;
  quote: string;
  from: string;
  meta?: string;
  claps?: number | null;
  onClap?: () => void;
  style?: CSSProperties;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <div style={{
      background: "var(--paper)",
      border: "var(--border-piece)",
      borderRadius: "var(--radius-card)",
      boxShadow: "var(--shadow-card)",
      padding: "13px 14px",
      color: "var(--ink-on-paper)",
      fontFamily: "var(--font-display)",
      ...style,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
        <span style={{
          width: 30, height: 30, flex: "none",
          display: "inline-flex", alignItems: "center", justifyContent: "center",
          background: `var(--accent-${accent})`,
          color: `var(--on-accent-${accent})`,
          border: "var(--border-row)",
          borderRadius: "var(--radius-tile)",
          font: "700 12px var(--font-display)",
        }}>
          {initials || (name || "?").slice(0, 1).toUpperCase()}
        </span>
        <span style={{ font: "var(--text-title)", flex: 1, minWidth: 0 }}>{name}</span>
        {award && <Badge variant="chip">{award}</Badge>}
      </div>
      <div style={{ font: "var(--text-quote)", marginTop: 8 }}>&ldquo;{quote}&rdquo;</div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
        <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>
          — {from}{meta ? " · " + meta : ""}
        </span>
        {claps != null && (
          <button
            type="button"
            onClick={onClap}
            aria-label={`Clap for ${name} (${claps} claps)`}
            onPointerDown={() => onClap && setPressed(true)}
            onPointerUp={() => setPressed(false)}
            onPointerLeave={() => setPressed(false)}
            style={{
              marginLeft: "auto",
              minHeight: 36,
              display: "inline-flex", alignItems: "center", gap: 4,
              font: "var(--text-badge)", fontFamily: "var(--font-display)",
              background: "var(--paper-2)",
              color: "var(--ink-on-paper)",
              border: "var(--border-chip)",
              borderRadius: "var(--radius-pill)",
              padding: "3px 10px",
              boxShadow: pressed ? "none" : "var(--shadow-chip)",
              transform: pressed ? "translate(1px, 1px)" : "none",
              transition: "transform 120ms ease-out",
              cursor: onClap ? "pointer" : "default",
            }}
          >
            👏 {claps}
          </button>
        )}
      </div>
    </div>
  );
}
