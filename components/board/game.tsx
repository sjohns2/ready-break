"use client";

// The Board — game components (ported from the design project's components/game).
// Trivia is our own format: full question on the phone, stacked A/B/C/D list,
// streak bonuses — never a colored-shape grid. RevealBar is the one
// sanctioned bar in the system (big-screen suspense tally).

import React, { useState, type CSSProperties, type ReactNode } from "react";
import { Badge } from "./core";
import { TileDots } from "./pieces";

/** Stacked trivia answer row (A/B/C/D). Full-width paper row. */
export function AnswerOption({
  letter,
  children,
  state = "idle",
  note,
  onClick,
  style,
}: {
  letter: string;
  children: ReactNode;
  state?: "idle" | "locked" | "correct" | "dimmed";
  note?: string;
  onClick?: () => void;
  style?: CSSProperties;
}) {
  const [pressed, setPressed] = useState(false);
  const active = state === "locked" || state === "correct";
  const tappable = state === "idle" && !!onClick;
  const autoNote = state === "locked" ? "✓ locked in" : state === "correct" ? "✓ correct" : null;
  const shownNote = note !== undefined ? note : autoNote;
  return (
    <div
      onClick={tappable ? onClick : undefined}
      // The core game action must be a keyboard action too.
      role={tappable ? "button" : undefined}
      tabIndex={tappable ? 0 : undefined}
      onKeyDown={
        tappable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick?.();
              }
            }
          : undefined
      }
      onPointerDown={() => tappable && setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      style={{
        display: "flex", alignItems: "center", gap: 10,
        background: active ? "var(--live-bg)" : "var(--paper)",
        color: active ? "var(--on-live)" : "var(--ink-on-paper)",
        border: "var(--border-row)",
        borderRadius: "var(--radius-row)",
        boxShadow: pressed ? "1px 1px 0 var(--shadow-color)" : "var(--shadow-row)",
        transform: pressed ? "translate(2px, 2px)" : "none",
        transition: "transform 120ms ease-out, box-shadow 120ms ease-out",
        padding: "11px 13px",
        opacity: state === "dimmed" ? 0.55 : 1,
        cursor: tappable ? "pointer" : "default",
        fontFamily: "var(--font-display)",
        ...style,
      }}
    >
      <span style={{
        width: 24, height: 24, flex: "none",
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        background: active ? "var(--ink)" : "var(--paper-2)",
        color: active ? "var(--paper)" : "var(--text-muted)",
        border: "var(--border-chip)",
        borderRadius: "var(--radius-tile-sm)",
        font: "700 12px var(--font-display)",
      }}>
        {letter}
      </span>
      <span style={{ font: "var(--text-title)", flex: 1 }}>{children}</span>
      {shownNote && (
        <span style={{ font: "var(--text-badge)", textTransform: "uppercase", letterSpacing: "0.04em", whiteSpace: "nowrap" }}>
          {shownNote}
        </span>
      )}
    </div>
  );
}

/** Trivia streak strip: 🔥 count + tile dots (never a bar) + bonus note. */
export function StreakMeter({
  streak = 0,
  max = 5,
  note = "streak bonus",
  style,
}: {
  streak?: number;
  max?: number;
  note?: string;
  style?: CSSProperties;
}) {
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 10,
      background: "var(--paper)",
      border: "var(--border-row)",
      borderRadius: "var(--radius-row)",
      boxShadow: "var(--shadow-row)",
      padding: "8px 12px",
      color: "var(--ink-on-paper)",
      fontFamily: "var(--font-display)",
      ...style,
    }}>
      <span style={{ font: "var(--text-badge)", textTransform: "uppercase", letterSpacing: "0.04em", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
        🔥 {streak} in a row
      </span>
      <TileDots total={max} filled={Math.min(streak, max)} showCount={false} />
      <span style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginLeft: "auto", whiteSpace: "nowrap" }}>
        {note}
      </span>
    </div>
  );
}

/** Big-screen tally bar for one trivia answer. Pre-reveal: neutral suspense tally; on reveal the correct bar fills with the dots accent. */
export function RevealBar({
  letter,
  label,
  count,
  pct = 0,
  correct = false,
  revealed = false,
  style,
}: {
  letter: string;
  label: string;
  count?: number | null;
  pct?: number;
  correct?: boolean;
  revealed?: boolean;
  style?: CSSProperties;
}) {
  const hot = correct && revealed;
  const dim = revealed && !correct;
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 9,
      color: "var(--ink-on-paper)",
      fontFamily: "var(--font-display)",
      opacity: dim ? 0.55 : 1,
      transition: "opacity 250ms ease-out",
      ...style,
    }}>
      <span style={{
        width: 22, height: 22, flex: "none",
        display: "inline-flex", alignItems: "center", justifyContent: "center",
        background: hot ? "var(--live-bg)" : "var(--paper-2)",
        color: hot ? "var(--on-live)" : "var(--text-muted)",
        border: "var(--border-chip)",
        borderRadius: "var(--radius-tile-sm)",
        font: "700 11px var(--font-display)",
      }}>
        {letter}
      </span>
      <span style={{
        flex: 1, height: 14, position: "relative",
        border: "var(--border-chip)",
        borderRadius: "var(--radius-pill)",
        background: "var(--paper-2)",
        overflow: "hidden",
      }}>
        <span style={{
          position: "absolute", inset: 0, right: "auto",
          width: Math.max(0, Math.min(100, pct)) + "%",
          background: hot ? "var(--dots)" : "var(--ink)",
          opacity: hot ? 1 : 0.25,
          transition: "width 350ms ease-out, background 250ms ease-out, opacity 250ms ease-out",
        }} />
      </span>
      <span style={{
        flex: "none", minWidth: 86, maxWidth: "45%",
        font: hot ? "var(--text-title)" : "var(--text-sub)",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        fontVariantNumeric: "tabular-nums",
      }}>
        {label}{hot ? " ✓" : ""}{count != null ? " · " + count : ""}
      </span>
    </div>
  );
}

function TeamChip({
  team,
  picked,
  onClick,
  disabled,
}: {
  team: { name: string; seed?: number | null };
  picked: boolean;
  onClick?: () => void;
  disabled?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  const tappable = !!onClick && !disabled;
  return (
    <button
      onClick={tappable ? onClick : undefined}
      onPointerDown={() => tappable && setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      style={{
        display: "inline-flex", alignItems: "center", gap: 4,
        font: "var(--text-badge)", fontFamily: "var(--font-display)",
        background: picked ? "var(--live-bg)" : "var(--paper-2)",
        color: picked ? "var(--on-live)" : "var(--ink-on-paper)",
        opacity: picked || tappable ? 1 : 0.6,
        border: "var(--border-chip)",
        borderRadius: "var(--radius-pill)",
        padding: "4px 10px",
        boxShadow: pressed ? "none" : picked ? "var(--shadow-chip)" : "none",
        transform: pressed ? "translate(1px, 1px)" : "none",
        transition: "transform 120ms ease-out",
        cursor: tappable ? "pointer" : "default",
        whiteSpace: "nowrap",
      }}
    >
      {team.seed != null && <span style={{ opacity: 0.6 }}>({team.seed})</span>}
      <span>{team.name}</span>
      {picked && <span>✓</span>}
    </button>
  );
}

/** Bracket matchup row: two team chips + vs. Tap a chip to pick; unpicked matchups flag "PICK!". */
export function MatchupCard({
  teamA,
  teamB,
  pick,
  onPick,
  locked = false,
  style,
}: {
  teamA: { name: string; seed?: number | null };
  teamB: { name: string; seed?: number | null };
  pick?: "a" | "b" | null;
  onPick?: (side: "a" | "b") => void;
  locked?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div style={{
      display: "flex", alignItems: "center", gap: 8,
      background: "var(--paper)",
      border: "var(--border-row)",
      borderRadius: "var(--radius-row)",
      boxShadow: "var(--shadow-row)",
      padding: "9px 11px",
      color: "var(--ink-on-paper)",
      fontFamily: "var(--font-display)",
      ...style,
    }}>
      <TeamChip team={teamA} picked={pick === "a"} disabled={locked} onClick={onPick && (() => onPick("a"))} />
      <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>vs</span>
      <TeamChip team={teamB} picked={pick === "b"} disabled={locked} onClick={onPick && (() => onPick("b"))} />
      {!pick && !locked && <Badge variant="new" style={{ marginLeft: "auto" }}>pick!</Badge>}
    </div>
  );
}
