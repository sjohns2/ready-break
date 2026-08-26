"use client";

// HUDDLE TRIVIA — phone view (per ui_kits/break-room/trivia.html):
// full question readable on the phone, stacked A/B/C/D list, lock in →
// dimmed others → REVEAL flips the correct row, streak meter at the bottom.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Badge, BoardButton, SectionLabel } from "@/components/board/core";
import { PaperCard } from "@/components/board/pieces";
import { AnswerOption, StreakMeter } from "@/components/board/game";
import { AppScene } from "@/components/board/scene";
import { errorMessage } from "@/lib/errors";

const LETTERS = ["A", "B", "C", "D"];

export default function TriviaPage() {
  const router = useRouter();
  const [employeeId, setEmployeeId] = useState<Id<"employees"> | null>(null);
  useEffect(() => {
    const id = localStorage.getItem("employeeId") as Id<"employees"> | null;
    if (!id) router.replace("/");
    else setEmployeeId(id);
  }, [router]);

  const live = useQuery(api.trivia.live);
  const progress = useQuery(
    api.trivia.myProgress,
    live && employeeId ? { sessionId: live.sessionId, employeeId } : "skip",
  );
  const answer = useMutation(api.trivia.answer);

  const shell = (children: React.ReactNode) => (
    <AppScene>
      <main style={{ maxWidth: 390, margin: "0 auto", minHeight: "100vh", padding: "16px 18px 24px", display: "flex", flexDirection: "column" }}>
        {children}
      </main>
    </AppScene>
  );

  if (!employeeId || live === undefined) {
    return shell(<span style={{ font: "var(--text-sub)", color: "var(--text-on-scene)" }}>Loading…</span>);
  }

  if (!live) {
    return shell(
      <>
        <SectionLabel as="h1">HUDDLE TRIVIA</SectionLabel>
        <PaperCard style={{ marginTop: 14, textAlign: "center" }}>
          <div style={{ fontSize: 30 }}>🧠</div>
          <div style={{ font: "var(--text-title)", marginTop: 6 }}>No game running right now.</div>
          <div style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginTop: 3 }}>
            When your manager hits LAUNCH, this is where you play.
          </div>
        </PaperCard>
        <Link href="/today" style={{ textDecoration: "none", marginTop: 14 }}>
          <BoardButton variant="paper" size="sm">← BACK TO THE BOARD</BoardButton>
        </Link>
      </>,
    );
  }

  const revealed = live.status === "revealed";
  const myPick = progress?.myAnswer ?? null;
  const gotIt = revealed && myPick != null && myPick === live.correctIndex;

  const stateOf = (i: number): "idle" | "locked" | "correct" | "dimmed" => {
    if (!revealed) {
      if (myPick == null) return "idle";
      return i === myPick ? "locked" : "dimmed";
    }
    if (i === live.correctIndex) return "correct";
    return "dimmed";
  };

  async function lockIn(i: number) {
    if (!employeeId || !live) return;
    try {
      await answer({ employeeId, sessionId: live.sessionId, optionIndex: i });
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Couldn't lock that in."));
    }
  }

  return shell(
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <SectionLabel as="h1">HUDDLE TRIVIA</SectionLabel>
        <Badge variant="pill">Q{live.questionIndex + 1} of {live.questionCount}</Badge>
      </div>
      <div style={{ font: "var(--text-question)", color: "var(--text-on-scene)", margin: "12px 0 12px" }}>
        {live.prompt}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
        {live.options.map((label, i) => (
          <AnswerOption
            key={i}
            letter={LETTERS[i] ?? String(i + 1)}
            state={stateOf(i)}
            note={revealed && i === live.correctIndex && gotIt ? "✓ you got it!" : undefined}
            onClick={myPick == null && !revealed ? () => void lockIn(i) : undefined}
          >
            {label}
          </AnswerOption>
        ))}
      </div>
      {revealed && (
        <div aria-live="polite" style={{ font: "var(--text-title)", color: "var(--text-on-scene)", marginTop: 12, textAlign: "center" }}>
          {gotIt ? "Nailed it 🎉 +1 streak" : myPick != null ? "Ooof — streak reset 💔" : "Time! No pick this round 😴"}
        </div>
      )}
      {!revealed && myPick == null && (
        <div style={{ font: "var(--text-sub)", color: "var(--text-section)", marginTop: 12, textAlign: "center" }}>
          {live.answersIn} locked in — no wrong answers* <span style={{ opacity: 0.7 }}>*probably</span>
        </div>
      )}
      <div style={{ flex: 1 }} />
      <StreakMeter
        streak={progress?.streak ?? 0}
        note={revealed && gotIt ? "streak bonus ×2" : "streak bonus"}
        style={{ marginTop: 14 }}
      />
      <Link href="/today" style={{ textDecoration: "none", marginTop: 12, textAlign: "center" }}>
        <span style={{ font: "var(--text-sub)", color: "var(--text-section)", textDecoration: "underline" }}>
          back to the Board
        </span>
      </Link>
    </>,
  );
}
