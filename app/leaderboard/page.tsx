"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { AnimatePresence, motion } from "framer-motion";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import { Podium, type PodiumPlayer } from "../components/Podium";
import { YouBar } from "../components/YouBar";
import { initialsOf, avatarColorOf, hexToRgba } from "@/lib/players";

const ACCENT = "#FF5A5F"; // coral — the "you" identity color

type Row = {
  contestantId: string;
  name: string;
  submitted: boolean;
  isAdvanced: boolean;
  simplePoints: number;
  advancedPoints: number;
};

type LeaderboardsData = {
  simple: Row[];
  advanced: Row[];
  awards: { champion: string[]; goldenBoot: string[] };
};

type UIPlayer = PodiumPlayer & {
  contestantId: string;
  rank: number;
  bonus: number;
  adv: boolean;
  firstName: string;
};

function readContestantId(): Id<"contestants"> | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("contestantId") as Id<"contestants"> | null;
}

export default function LeaderboardPage() {
  const [view, setView] = useState<"simple" | "advanced">("simple");
  const myId = readContestantId();

  const data: LeaderboardsData | undefined = useQuery(
    api.leaderboard.leaderboards,
  );

  const adv = view === "advanced";
  const source = (adv ? data?.advanced : data?.simple) ?? [];

  const players: UIPlayer[] = source.map((r, i) => ({
    contestantId: r.contestantId,
    rank: i + 1,
    name: r.name,
    firstName: r.name.split(/\s+/)[0] || r.name,
    initials: initialsOf(r.name),
    avatarColor: avatarColorOf(r.name),
    points: adv ? r.advancedPoints : r.simplePoints,
    bonus: Math.max(r.advancedPoints - r.simplePoints, 0),
    adv: r.isAdvanced,
    me: r.contestantId === myId,
  }));

  const hasPodium = players.length >= 3;
  const rows = hasPodium ? players.slice(3) : players;
  const me = players.find((p) => p.me);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col">
      <div className="flex flex-1 flex-col gap-4 px-4 pb-2 pt-3">
        {/* Back link */}
        <Link
          href="/dashboard"
          className="font-display text-[13px] font-semibold text-muted-foreground"
        >
          ← My Bracket
        </Link>

        {/* Header */}
        <div>
          <h1 className="font-display text-[26px] font-bold leading-none text-foreground">
            Leaderboard 🏆
          </h1>
          <div className="mt-1.5 flex items-center gap-1.5">
            <span className="h-[7px] w-[7px] animate-pulse rounded-full bg-secondary" />
            <span className="text-[12.5px] font-semibold text-muted-foreground">
              Updates live as results come in
            </span>
          </div>
        </div>

        {/* Simple / Advanced toggle + explainer */}
        <div>
          <div className="flex gap-1.5 rounded-full bg-accent p-1">
            {(["simple", "advanced"] as const).map((v) => {
              const on = view === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={`flex-1 rounded-full py-2 text-center font-display text-[13px] font-semibold capitalize transition-colors ${
                    on ? "bg-secondary text-white" : "bg-transparent text-fg-subtle"
                  }`}
                >
                  {v}
                </button>
              );
            })}
          </div>
          <div className="mt-2.5 flex items-start gap-1.5 px-1">
            <span className="flex-shrink-0 text-xs">{adv ? "✨" : "⚖️"}</span>
            <span className="text-[11.5px] font-semibold leading-[1.4] text-fg-subtle">
              {adv
                ? "Full scoring — extra-time, PK & exact-score bonuses count. See where advanced brackets land."
                : "Base points only. Advanced bonuses set aside so every bracket is compared evenly."}
            </span>
          </div>
        </div>

        {data === undefined ? (
          <p className="mt-4 text-sm text-muted-foreground">Loading…</p>
        ) : players.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            {adv
              ? "No advanced brackets yet."
              : "No entries yet — be the first to pick."}
          </p>
        ) : (
          <>
            {hasPodium && (
              <Podium
                first={players[0]}
                second={players[1]}
                third={players[2]}
                accentColor={ACCENT}
              />
            )}

            {/* Ranked rows */}
            <div className="flex flex-col gap-2">
              <AnimatePresence initial={false}>
                {rows.map((p) => (
                  <motion.div
                    key={p.contestantId}
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: "spring", stiffness: 500, damping: 40 }}
                    className="flex items-center gap-3 rounded-2xl px-3 py-2.5"
                    style={{
                      background: p.me ? hexToRgba(ACCENT, 0.1) : "var(--card)",
                      border: p.me
                        ? `2px solid ${ACCENT}`
                        : "1px solid var(--border-soft)",
                      boxShadow: p.me
                        ? `0 6px 16px ${hexToRgba(ACCENT, 0.16)}`
                        : "none",
                    }}
                  >
                    <div
                      className="w-[22px] flex-shrink-0 text-center font-display text-sm font-bold"
                      style={{ color: p.me ? ACCENT : "var(--fg-faint)" }}
                    >
                      {p.rank}
                    </div>
                    <div
                      className="flex h-[38px] w-[38px] flex-shrink-0 items-center justify-center rounded-full font-display text-[13px] font-bold text-white"
                      style={{ background: p.me ? ACCENT : p.avatarColor }}
                    >
                      {p.initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="truncate font-display text-sm font-semibold"
                          style={{ color: p.me ? ACCENT : "var(--foreground)" }}
                        >
                          {p.name}
                        </span>
                        {adv && p.adv && (
                          <span className="flex-shrink-0 rounded-md bg-teal-tint px-1.5 py-0.5 text-[8px] font-bold tracking-[0.05em] text-secondary">
                            ADV
                          </span>
                        )}
                      </div>
                      {adv && p.adv && p.bonus > 0 && (
                        <div className="mt-0.5 text-[10.5px] font-bold text-secondary">
                          +{p.bonus} bonus
                        </div>
                      )}
                    </div>
                    <div className="flex-shrink-0 text-right">
                      <div
                        className="font-display text-base font-bold leading-none"
                        style={{ color: p.me ? ACCENT : "var(--foreground)" }}
                      >
                        {p.points}
                      </div>
                      <div
                        className="text-[9px] font-bold tracking-[0.05em]"
                        style={{ color: p.me ? hexToRgba(ACCENT, 0.6) : "var(--fg-faint)" }}
                      >
                        PTS
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </>
        )}
      </div>

      {/* Pinned "Your standing" you-bar */}
      {me && (
        <YouBar
          rank={me.rank}
          firstName={me.firstName}
          initials={me.initials}
          points={me.points}
          accentColor={ACCENT}
          theme="Ink"
        />
      )}
    </main>
  );
}
