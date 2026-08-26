"use client";

// Trivia desk: build the question list (stacked A/B/C/D, tap the letter to
// mark the correct one), LAUNCH, then drive the game — the big screen and
// every phone follow along live. REVEAL ✨ → NEXT Q →.

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Badge, BoardButton, SectionLabel, TextField } from "@/components/board/core";
import { PaperCard } from "@/components/board/pieces";
import { RevealBar } from "@/components/board/game";
import { errorMessage } from "@/lib/errors";
import { localDateString } from "../../convex/lib/huddle";

const LETTERS = ["A", "B", "C", "D"];

type DraftQ = { prompt: string; options: string[]; correctIndex: number };

const emptyQ = (): DraftQ => ({ prompt: "", options: ["", "", "", ""], correctIndex: 0 });

export function TriviaControl({ adminId }: { adminId: Id<"admins"> }) {
  const live = useQuery(api.trivia.live);
  const teamSize = useQuery(api.access.teamSize) ?? 0;
  const launch = useMutation(api.trivia.launch);
  const reveal = useMutation(api.trivia.reveal);
  const next = useMutation(api.trivia.next);
  const end = useMutation(api.trivia.end);

  const [draft, setDraft] = useState<DraftQ[]>([emptyQ()]);

  /* ── Live control desk ── */
  if (live) {
    const revealed = live.status === "revealed";
    const crew = Math.max(teamSize, live.answersIn, 1);
    return (
      <PaperCard>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <SectionLabel on="question">TRIVIA — LIVE</SectionLabel>
          <Badge variant="live">Q{live.questionIndex + 1} of {live.questionCount} · {live.answersIn} in</Badge>
        </div>
        <div style={{ font: "var(--text-question)", fontSize: 19, marginTop: 10 }}>{live.prompt}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
          {live.options.map((label, i) => (
            <RevealBar
              key={i}
              letter={LETTERS[i] ?? String(i + 1)}
              label={label}
              count={live.tally[i]}
              pct={Math.max(4, Math.round((live.tally[i] / crew) * 100))}
              correct={live.correctIndex === i}
              revealed={revealed}
            />
          ))}
        </div>
        <div style={{ display: "flex", gap: 9, marginTop: 14, flexWrap: "wrap" }}>
          {!revealed ? (
            <BoardButton
              variant="ink"
              style={{ flex: 1 }}
              onClick={() =>
                void reveal({ adminId, sessionId: live.sessionId })
                  .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't reveal.")))
              }
            >
              REVEAL ✨
            </BoardButton>
          ) : (
            <BoardButton
              style={{ flex: 1 }}
              onClick={() =>
                void next({ adminId, sessionId: live.sessionId })
                  .then((r) => { if (r.done) toast.success("That's the game! 🏁"); })
                  .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't advance.")))
              }
            >
              NEXT Q →
            </BoardButton>
          )}
          <BoardButton
            variant="paper"
            size="sm"
            onClick={() =>
              void end({ adminId, sessionId: live.sessionId })
                .then(() => toast.message("Game ended."))
                .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't end it.")))
            }
          >
            END
          </BoardButton>
        </div>
      </PaperCard>
    );
  }

  /* ── Builder ── */
  const setQ = (qi: number, patch: Partial<DraftQ>) =>
    setDraft((rows) => rows.map((q, i) => (i === qi ? { ...q, ...patch } : q)));

  const ready = draft.filter(
    (q) => q.prompt.trim() && q.options.filter((o) => o.trim()).length >= 2 && q.options[q.correctIndex]?.trim(),
  );

  async function doLaunch() {
    try {
      const questions = ready.map((q) => {
        // Keep only filled options, re-anchoring the correct index.
        const filled = q.options.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o);
        return {
          prompt: q.prompt.trim(),
          options: filled.map((x) => x.o),
          correctIndex: filled.findIndex((x) => x.i === q.correctIndex),
        };
      });
      await launch({ adminId, date: localDateString(new Date()), questions });
      toast.success("Trivia is live — it's on the big screen 🧠");
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Couldn't launch."));
    }
  }

  return (
    <>
      <PaperCard>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <SectionLabel on="question">BUILD TODAY&apos;S GAME</SectionLabel>
          <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>
            tap a letter to mark the right answer
          </span>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 12 }}>
          {draft.map((q, qi) => (
            <div key={qi} style={{ border: "var(--border-chip)", borderRadius: "var(--radius-row)", padding: 11, background: "var(--paper-2)" }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span style={{ font: "var(--text-badge)", color: "var(--text-muted)" }}>Q{qi + 1}</span>
                <TextField placeholder="The question" value={q.prompt} onChange={(v) => setQ(qi, { prompt: v })} style={{ background: "var(--paper)" }} />
                {draft.length > 1 && (
                  <BoardButton variant="paper" size="sm" ariaLabel="Remove question"
                    onClick={() => setDraft((rows) => rows.filter((_, i) => i !== qi))}>
                    ✕
                  </BoardButton>
                )}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 7, marginTop: 8 }}>
                {q.options.map((opt, oi) => (
                  <div key={oi} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <button
                      type="button"
                      onClick={() => setQ(qi, { correctIndex: oi })}
                      title="Mark as the correct answer"
                      aria-label={`Mark option ${LETTERS[oi]} of question ${qi + 1} as the correct answer`}
                      aria-pressed={q.correctIndex === oi}
                      style={{
                        width: 26, height: 26, flex: "none",
                        display: "inline-flex", alignItems: "center", justifyContent: "center",
                        background: q.correctIndex === oi ? "var(--live-bg)" : "var(--paper)",
                        color: q.correctIndex === oi ? "var(--on-live)" : "var(--text-muted)",
                        border: "var(--border-chip)",
                        borderRadius: "var(--radius-tile-sm)",
                        font: "700 12px var(--font-display)",
                        cursor: "pointer",
                      }}
                    >
                      {LETTERS[oi]}
                    </button>
                    <TextField placeholder={`Option ${LETTERS[oi]}${oi > 1 ? " (optional)" : ""}`} value={opt}
                      onChange={(v) => setQ(qi, { options: q.options.map((o, i) => (i === oi ? v : o)) })}
                      style={{ background: "var(--paper)" }} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 9, marginTop: 12 }}>
          <BoardButton variant="paper" size="sm" onClick={() => setDraft((rows) => [...rows, emptyQ()])}>
            + ADD QUESTION
          </BoardButton>
          <BoardButton variant="ink" disabled={ready.length === 0} onClick={() => void doLaunch()} style={{ marginLeft: "auto" }}>
            ▶ LAUNCH TRIVIA
          </BoardButton>
        </div>
        <div style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginTop: 8 }}>
          {ready.length} Q{ready.length === 1 ? "" : "s"} ready · ~{Math.max(1, ready.length)} min · takes over the big screen
        </div>
      </PaperCard>
    </>
  );
}
