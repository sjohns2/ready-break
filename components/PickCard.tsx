"use client";

// Bracket Pick Card — Direction 1c "Playful".
// Faithful recreation of the Claude Design handoff
// (design_handoff_bracket_pick_card/Bracket Pick Card.dc.html). Presentational
// and fully controlled: all state + persistence live in the card-stack
// container. Colors reference the semantic theme tokens (globals.css) so the
// card reskins with the device's light/dark preference.

import { Minus, Plus, Check, Lock, Flame } from "lucide-react";

export type ResultType = "FT" | "AET" | "PK";
export type Mode = "simple" | "advanced";
export type DotState = "done" | "current" | "upcoming";

export type CardTeam = { id: string; name: string; code: string };

const fredoka = "[font-family:var(--font-fredoka)]";
const nunito = "[font-family:var(--font-nunito)]";

export type PickCardProps = {
  roundLabel: string;
  tutorial?: boolean;
  lockHint?: string;
  streak: number;
  dots: DotState[];
  prompt: string;
  teamA?: CardTeam;
  teamB?: CardTeam;
  notReady?: string | null;
  locked?: boolean;
  winner?: string;
  mode: Mode;
  result?: ResultType;
  goalsA: number;
  goalsB: number;
  pkA: number;
  pkB: number;
  ctaLabel: string;
  canLock: boolean;
  onPick: (teamId: string) => void;
  onMode: (m: Mode) => void;
  onResult: (r: ResultType) => void;
  onGoals: (side: "a" | "b", delta: number) => void;
  onPk: (side: "a" | "b", delta: number) => void;
  onLock: () => void;
};

// Deterministic pastel gradient for a team's flag chip, derived from its code.
// (Real flag assets can be dropped in here later — see handoff "Assets".)
export function chipGradient(code: string): string {
  let h = 0;
  for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const h2 = (h + 40) % 360;
  return `linear-gradient(150deg, hsl(${h} 70% 62%), hsl(${h2} 72% 48%))`;
}

function FlagChip({ code, selected }: { code: string; selected: boolean }) {
  return (
    <div
      className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-[13px] border-2 text-[11px] font-extrabold text-white/95"
      style={{
        background: chipGradient(code),
        borderColor: selected ? "rgba(255,255,255,.7)" : "rgba(255,255,255,.6)",
      }}
    >
      {code.slice(0, 3).toUpperCase()}
    </div>
  );
}

function TeamRow({
  team,
  selected,
  disabled,
  onClick,
}: {
  team: CardTeam;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="flex w-full items-center gap-[13px] rounded-[20px] border-2 p-[14px] text-left transition-all duration-200 disabled:cursor-default"
      style={
        selected
          ? {
              borderColor: "var(--primary)",
              background: "var(--primary)",
              boxShadow: "var(--shadow-glow)",
            }
          : { borderColor: "var(--border)", background: "var(--card)" }
      }
    >
      <FlagChip code={team.code} selected={selected} />
      <div className="min-w-0 flex-1">
        <div
          className={`${fredoka} truncate text-[19px] font-semibold leading-none`}
          style={{ color: selected ? "var(--primary-foreground)" : "var(--foreground)" }}
        >
          {team.name}
        </div>
        <div
          className="mt-1 text-[12px] font-bold"
          style={{ color: selected ? "rgba(255,255,255,.85)" : "var(--fg-faint)" }}
        >
          {team.code}
        </div>
      </div>
      {selected && <Check className="h-5 w-5 flex-shrink-0 text-white" strokeWidth={3} />}
    </button>
  );
}

function Stepper({
  value,
  variant,
  label,
  disabled,
  onDec,
  onInc,
}: {
  value: number;
  variant: "score" | "pk";
  label: string;
  disabled?: boolean;
  onDec: () => void;
  onInc: () => void;
}) {
  const isScore = variant === "score";
  return (
    <div className="flex flex-1 flex-col gap-[5px]">
      <div
        className={`${fredoka} truncate text-center text-[11px] font-bold uppercase tracking-[.04em]`}
        style={{ color: isScore ? "var(--muted-foreground)" : "var(--secondary)" }}
      >
        {label}
      </div>
      <div
        className="flex items-center justify-between rounded-[16px] border-2 px-[7px] py-[5px]"
        style={
          isScore
            ? { background: "var(--card)", borderColor: "var(--border)" }
            : { background: "var(--teal-tint)", borderColor: "color-mix(in srgb, var(--secondary) 40%, transparent)" }
        }
      >
        <button
          type="button"
          disabled={disabled}
          onClick={onDec}
          className="flex h-7 w-7 items-center justify-center rounded-full disabled:opacity-40"
          style={
            isScore
              ? { background: "var(--primary-tint)", color: "var(--primary-soft)" }
              : { background: "var(--card)", color: "var(--secondary)" }
          }
          aria-label={`decrease ${label}`}
        >
          <Minus className="h-4 w-4" strokeWidth={3} />
        </button>
        <span className={`${fredoka} text-[20px] font-bold text-foreground`}>{value}</span>
        <button
          type="button"
          disabled={disabled}
          onClick={onInc}
          className="flex h-7 w-7 items-center justify-center rounded-full text-white disabled:opacity-40"
          style={{ background: isScore ? "var(--primary)" : "var(--secondary)" }}
          aria-label={`increase ${label}`}
        >
          <Plus className="h-4 w-4" strokeWidth={3} />
        </button>
      </div>
    </div>
  );
}

function SectionLabel({ children, color }: { children: React.ReactNode; color: string }) {
  return (
    <div
      className={`${fredoka} mb-[7px] text-[10px] font-bold uppercase tracking-[.04em]`}
      style={{ color }}
    >
      {children}
    </div>
  );
}

export default function PickCard(props: PickCardProps) {
  const {
    roundLabel,
    tutorial,
    lockHint,
    streak,
    dots,
    prompt,
    teamA,
    teamB,
    notReady,
    locked,
    winner,
    mode,
    result,
    goalsA,
    goalsB,
    pkA,
    pkB,
    ctaLabel,
    canLock,
    onPick,
    onMode,
    onResult,
    onGoals,
    onPk,
    onLock,
  } = props;

  const advanced = mode === "advanced";
  const disabled = !!locked;

  return (
    <div
      className={`${nunito} mx-auto flex min-h-[560px] w-full max-w-[420px] flex-col gap-[15px] rounded-[28px] px-[19px] pb-[20px] pt-[8px]`}
      style={{ background: "var(--background)" }}
    >
      {/* Round pill + streak */}
      <div className="flex items-center justify-between pt-2">
        <span
          className={`${fredoka} rounded-full px-[13px] py-[6px] text-[13px] font-semibold text-white`}
          style={{ background: "var(--primary)" }}
        >
          {roundLabel}
          {tutorial ? " · tutorial" : ""}
        </span>
        {streak > 0 && (
          <span
            className={`${fredoka} flex items-center gap-[5px] text-[14px] font-semibold`}
            style={{ color: "var(--secondary)" }}
          >
            <Flame className="h-4 w-4" />
            {streak}-streak
          </span>
        )}
      </div>

      {/* Per-match lock time */}
      {lockHint && (
        <p className="text-center text-[11px] font-semibold text-muted-foreground">
          {lockHint}
        </p>
      )}

      {/* Progress dots */}
      <div className="flex items-center justify-center gap-[6px]">
        {dots.map((d, i) => (
          <span
            key={i}
            className="rounded-full"
            style={
              d === "current"
                ? {
                    width: 13,
                    height: 13,
                    background: "var(--primary)",
                    boxShadow: "0 0 0 4px var(--primary-tint)",
                  }
                : d === "done"
                  ? { width: 9, height: 9, background: "var(--secondary)" }
                  : { width: 9, height: 9, background: "var(--border)" }
            }
          />
        ))}
      </div>

      {notReady ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 py-10 text-center">
          <span
            className={`${fredoka} text-[17px] font-semibold`}
            style={{ color: "var(--foreground)" }}
          >
            {roundLabel}
          </span>
          <p className="max-w-[240px] text-[13px] font-semibold" style={{ color: "var(--muted-foreground)" }}>
            {notReady}
          </p>
        </div>
      ) : (
        <>
          {/* Prompt */}
          <div
            className={`${fredoka} text-center text-[17px] font-semibold`}
            style={{ color: "var(--foreground)" }}
          >
            {locked ? "Picks are locked 🔒" : prompt}
          </div>

          {/* Matchup */}
          <div className="relative flex flex-col gap-[11px]">
            {teamA && (
              <TeamRow
                team={teamA}
                selected={winner === teamA.id}
                disabled={disabled}
                onClick={() => onPick(teamA.id)}
              />
            )}
            {teamB && (
              <TeamRow
                team={teamB}
                selected={winner === teamB.id}
                disabled={disabled}
                onClick={() => onPick(teamB.id)}
              />
            )}
            <div
              className={`${fredoka} absolute left-1/2 top-1/2 flex h-[34px] w-[34px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[12px] font-bold`}
              style={{
                background: "var(--amber)",
                color: "var(--on-amber)",
                boxShadow: "0 0 0 5px var(--background)",
              }}
            >
              VS
            </div>
          </div>

          {/* Mode toggle */}
          <div
            className="flex gap-[6px] rounded-full p-[4px]"
            style={{ background: "var(--accent)" }}
          >
            {(["simple", "advanced"] as const).map((m) => {
              const active = mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  disabled={disabled}
                  onClick={() => onMode(m)}
                  className={`${fredoka} flex-1 rounded-full py-[9px] text-center text-[13px] font-semibold capitalize transition-all duration-150 disabled:cursor-default`}
                  style={{
                    background: active ? "var(--secondary)" : "var(--card)",
                    color: active ? "var(--secondary-foreground)" : "var(--fg-subtle)",
                  }}
                >
                  {m}
                </button>
              );
            })}
          </div>

          {/* Simple hint */}
          {!advanced && (
            <div
              className="text-center text-[12px] font-semibold"
              style={{ color: "var(--muted-foreground)" }}
            >
              Simple bracket — winner only 🎯
            </div>
          )}

          {/* Advanced fields */}
          {advanced && (
            <div className="flex flex-col gap-[14px]">
              <div>
                <SectionLabel color="var(--muted-foreground)">How&apos;d it end?</SectionLabel>
                <div className="flex gap-[7px]">
                  {(
                    [
                      ["FT", "90'"],
                      ["AET", "Extra"],
                      ["PK", "Pens"],
                    ] as const
                  ).map(([val, txt]) => {
                    const active = result === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        disabled={disabled}
                        onClick={() => onResult(val)}
                        className={`${fredoka} flex-1 rounded-[14px] py-[10px] text-center text-[13px] font-semibold transition-all duration-150 disabled:cursor-default`}
                        style={{
                          background: active ? "var(--secondary)" : "var(--card)",
                          color: active ? "var(--secondary-foreground)" : "var(--fg-subtle)",
                        }}
                      >
                        {txt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <SectionLabel color="var(--muted-foreground)">Score</SectionLabel>
                <div className="flex justify-between gap-[10px]">
                  <Stepper
                    value={goalsA}
                    variant="score"
                    label={teamA?.code ?? "Team A"}
                    disabled={disabled}
                    onDec={() => onGoals("a", -1)}
                    onInc={() => onGoals("a", 1)}
                  />
                  <Stepper
                    value={goalsB}
                    variant="score"
                    label={teamB?.code ?? "Team B"}
                    disabled={disabled}
                    onDec={() => onGoals("b", -1)}
                    onInc={() => onGoals("b", 1)}
                  />
                </div>
              </div>

              {result === "PK" && (
                <div className="flex flex-col">
                  <SectionLabel color="var(--secondary)">Shootout 🥅</SectionLabel>
                  <div className="flex justify-between gap-[10px]">
                    <Stepper
                      value={pkA}
                      variant="pk"
                      label={teamA?.code ?? "Team A"}
                      disabled={disabled}
                      onDec={() => onPk("a", -1)}
                      onInc={() => onPk("a", 1)}
                    />
                    <Stepper
                      value={pkB}
                      variant="pk"
                      label={teamB?.code ?? "Team B"}
                      disabled={disabled}
                      onDec={() => onPk("b", -1)}
                      onInc={() => onPk("b", 1)}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* CTA */}
      <div className="mt-auto pt-[6px]">
        <button
          type="button"
          disabled={!canLock}
          onClick={onLock}
          className={`${fredoka} flex w-full items-center justify-center gap-2 rounded-[18px] py-[15px] text-[16px] font-semibold text-white transition-opacity disabled:opacity-40`}
          style={{ background: "var(--hero)", boxShadow: "var(--shadow-card)" }}
        >
          {ctaLabel}
          {!locked && !notReady && <Lock className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
