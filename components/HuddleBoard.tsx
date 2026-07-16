"use client";

// The huddle's sections rendered as Board pieces, shared by the feed
// (/today, interactive) and the archive detail (read-only). Feed-level
// pieces that aren't part of a huddle document — shout-outs, the trivia
// slab — live in the pages themselves.

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { Badge, BoardButton, SectionLabel, TextField } from "@/components/board/core";
import { AnnouncementRow, LetterTile, PaperCard, TileDots, type TileAccent } from "@/components/board/pieces";
import { errorMessage } from "@/lib/errors";
import { TRAINING_KIND_LABELS } from "../convex/lib/huddle";

type Huddle = Doc<"huddles">;
export type BoardEmployee = {
  _id: Id<"employees">;
  employeeCode: string;
  firstName: string;
  lastName: string;
};
type Announcement = Huddle["announcements"][number];

const WEEKDAYS = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];

export function weekdayOf(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return WEEKDAYS[new Date(y, m - 1, d).getDay()];
}

/* ── The question card — always first on the Board ─────────────────────── */

export function QuestionCard({ huddle, employee, live }: {
  huddle: Huddle;
  employee?: BoardEmployee;
  live: boolean;
}) {
  const answers = useQuery(api.huddles.listIcebreakerAnswers, { huddleId: huddle._id }) ?? [];
  const teamSize = useQuery(api.access.teamSize) ?? 0;
  const submit = useMutation(api.huddles.submitIcebreakerAnswer);
  const mine = employee ? answers.find((a) => a.employeeId === employee._id) : undefined;
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);

  if (!huddle.icebreakerQuestion) return null;
  const interactive = !!employee && live;
  const dotsTotal = Math.max(teamSize, answers.length, 1);

  async function send() {
    if (!employee || !draft.trim()) return;
    try {
      await submit({ employeeId: employee._id, huddleId: huddle._id, answer: draft });
      toast.success(mine ? "Answer updated!" : "It's on the big screen 🎉");
      setEditing(false);
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Couldn't send your answer."));
    }
  }

  return (
    <PaperCard>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <SectionLabel on="question" style={{ fontSize: 11 }}>{weekdayOf(huddle.date)}&apos;S QUESTION</SectionLabel>
        {live && <Badge variant="live">LIVE</Badge>}
      </div>
      <div style={{ font: "var(--text-question)", marginTop: 8 }}>{huddle.icebreakerQuestion}</div>

      {interactive && mine && !editing ? (
        <div style={{ marginTop: 13, font: "var(--text-title)", color: "var(--label-question)" }}>
          Sent! &ldquo;{mine.answer}&rdquo; is on the big screen 🎉{" "}
          <span
            style={{ font: "var(--text-sub)", textDecoration: "underline", cursor: "pointer", color: "var(--text-muted)" }}
            onClick={() => { setDraft(mine.answer); setEditing(true); }}
          >
            edit
          </span>
        </div>
      ) : interactive ? (
        <form
          style={{ display: "flex", gap: 8, marginTop: 13 }}
          onSubmit={(e) => { e.preventDefault(); void send(); }}
        >
          <TextField placeholder="Type it…" value={draft} onChange={setDraft} maxLength={280} />
          <BoardButton type="submit">GO</BoardButton>
        </form>
      ) : null}

      <TileDots total={dotsTotal} filled={answers.length} style={{ marginTop: 12 }} />

      {/* Everyone's answers, once you're on the board (or read-only views). */}
      {answers.length > 0 && (!interactive || mine) && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 12 }}>
          {answers.map((a) => (
            <div key={a.answerId} style={{
              background: "var(--paper-2)", border: "var(--border-chip)",
              borderRadius: "var(--radius-field)", padding: "7px 11px", font: "var(--text-sub)", fontSize: 13,
            }}>
              <span style={{ fontWeight: 700 }}>{a.name}:</span> {a.answer}
            </div>
          ))}
        </div>
      )}
    </PaperCard>
  );
}

/* ── STUFF WORTH KNOWING ───────────────────────────────────────────────── */

function announcementTile(a: Announcement, i: number): { letter: string; accent: TileAccent } {
  const accents: TileAccent[] = [1, 2, 3];
  return {
    letter: (a.letter?.trim() || a.title.trim().charAt(0) || "i").slice(0, 1),
    accent: (a.accent ?? accents[i % 3]) as TileAccent,
  };
}

export function AnnouncementsSection({ huddle, postedBy }: { huddle: Huddle; postedBy?: string }) {
  const [open, setOpen] = useState<number | null>(null);
  if (huddle.announcements.length === 0) return null;
  const modal = open != null ? huddle.announcements[open] : null;
  return (
    <>
      <SectionLabel style={{ margin: "18px 0 9px" }}>STUFF WORTH KNOWING</SectionLabel>
      <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
        {huddle.announcements.map((a, i) => {
          const tile = announcementTile(a, i);
          return (
            <AnnouncementRow
              key={i}
              letter={tile.letter}
              accent={tile.accent}
              title={a.title}
              sub={a.sub}
              trailing={a.body ? "chevron" : "none"}
              onClick={a.body ? () => setOpen(i) : undefined}
            />
          );
        })}
      </div>
      {modal && (
        <div
          onClick={() => setOpen(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, zIndex: 40 }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 350 }}>
            <PaperCard>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <SectionLabel on="question" style={{ fontSize: 11 }}>{modal.tag || "HEADS UP"}</SectionLabel>
                <span onClick={() => setOpen(null)} style={{ cursor: "pointer", font: "var(--text-title)" }}>✕</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
                <LetterTile {...announcementTile(modal, open ?? 0)} />
                <div style={{ font: "var(--text-question)", fontSize: 19 }}>{modal.title}</div>
              </div>
              {postedBy && (
                <div style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginTop: 4 }}>
                  Posted by {postedBy}
                </div>
              )}
              {modal.body && <div style={{ font: "var(--text-body)", marginTop: 10, whiteSpace: "pre-wrap" }}>{modal.body}</div>}
            </PaperCard>
          </div>
        </div>
      )}
    </>
  );
}

/* ── THE NUMBERS ───────────────────────────────────────────────────────── */

export function NumbersSection({ huddle }: { huddle: Huddle }) {
  const { numbers } = huddle;
  if (numbers.kpis.length === 0 && !numbers.recapNotes) return null;
  return (
    <>
      <SectionLabel style={{ margin: "18px 0 9px" }}>THE NUMBERS</SectionLabel>
      <PaperCard>
        {numbers.kpis.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", font: "var(--text-badge)", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.06em", padding: "0 0 7px" }}>
              <span style={{ flex: 1.2 }}>KPI</span>
              <span style={{ flex: 1 }}>Yesterday</span>
              <span style={{ flex: 1 }}>Today&apos;s goal</span>
            </div>
            {numbers.kpis.map((k, i) => (
              <div key={i} style={{ display: "flex", alignItems: "baseline", padding: "7px 0", borderTop: "var(--border-chip)" }}>
                <span style={{ flex: 1.2, font: "var(--text-title)" }}>{k.label}</span>
                <span style={{ flex: 1, font: "var(--text-sub)", fontSize: 14 }}>{k.yesterday ?? "—"}</span>
                <span style={{ flex: 1, font: "var(--text-title)", color: "var(--label-question)" }}>{k.goal ?? "—"}</span>
              </div>
            ))}
          </div>
        )}
        {numbers.recapNotes && (
          <div style={{ font: "var(--text-body)", color: "var(--text-muted)", marginTop: numbers.kpis.length ? 8 : 0, whiteSpace: "pre-wrap" }}>
            {numbers.recapNotes}
          </div>
        )}
      </PaperCard>
    </>
  );
}

/* ── TRAINING TIME ─────────────────────────────────────────────────────── */

export function TrainingSection({ huddle }: { huddle: Huddle }) {
  const t = huddle.training;
  if (!t) return null;
  return (
    <>
      <SectionLabel style={{ margin: "18px 0 9px" }}>TRAINING TIME</SectionLabel>
      <PaperCard>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <LetterTile letter="T" accent={3} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ font: "var(--text-title)" }}>{t.title}</div>
            <div style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>
              {TRAINING_KIND_LABELS[t.kind] ?? t.kind}
            </div>
          </div>
          <Badge variant="chip">{TRAINING_KIND_LABELS[t.kind] ?? t.kind}</Badge>
        </div>
        {t.notes && <div style={{ font: "var(--text-body)", marginTop: 9, whiteSpace: "pre-wrap" }}>{t.notes}</div>}
        {t.url && (
          <a href={t.url} target="_blank" rel="noreferrer" style={{ textDecoration: "none", display: "block", marginTop: 11 }}>
            <BoardButton variant="ink" style={{ width: "100%" }}>OPEN ▶</BoardButton>
          </a>
        )}
        {t.groups.length > 0 && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 11 }}>
            {t.groups.map((g, i) => (
              <div key={i} style={{ background: "var(--paper-2)", border: "var(--border-chip)", borderRadius: "var(--radius-field)", padding: "8px 11px" }}>
                <div style={{ font: "var(--text-badge)", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--label-question)" }}>{g.name}</div>
                <div style={{ font: "var(--text-sub)", fontSize: 13, marginTop: 3 }}>{g.members.join(", ")}</div>
              </div>
            ))}
          </div>
        )}
      </PaperCard>
    </>
  );
}

/* ── ZONES & BREAKS ────────────────────────────────────────────────────── */

export function AssignmentsSection({ huddle, employee }: { huddle: Huddle; employee?: BoardEmployee }) {
  const rows = huddle.assignments;
  const mine = useMemo(
    () => (employee ? rows.find((r) => r.employeeCode === employee.employeeCode) : undefined),
    [rows, employee],
  );
  if (rows.length === 0) return null;
  return (
    <>
      <SectionLabel style={{ margin: "18px 0 9px" }}>ZONES &amp; BREAKS</SectionLabel>
      {mine && (
        <PaperCard size="row" style={{ marginBottom: 9, background: "var(--live-bg)", color: "var(--on-live)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ font: "var(--text-title)", flex: 1 }}>
              You&apos;re in {mine.zone}{mine.breakTime ? ` · break at ${mine.breakTime}` : ""}
            </span>
            <span style={{ font: "var(--text-badge)" }}>THAT&apos;S YOU ⭐</span>
          </div>
        </PaperCard>
      )}
      <PaperCard>
        <div style={{ display: "flex", flexDirection: "column" }}>
          {rows.map((r, i) => {
            const isMe = employee && r.employeeCode === employee.employeeCode;
            return (
              <div key={i} style={{
                display: "flex", alignItems: "center", gap: 8,
                padding: "7px 0",
                borderTop: i === 0 ? "none" : "var(--border-chip)",
              }}>
                <span style={{ flex: 1.2, font: "var(--text-title)" }}>
                  {r.name}{isMe ? " ⭐" : ""}
                </span>
                <span style={{ flex: 1, font: "var(--text-sub)", fontSize: 13 }}>{r.zone}</span>
                <span style={{ flex: 0.7, font: "var(--text-sub)", fontSize: 13, color: "var(--text-muted)", textAlign: "right" }}>
                  {r.breakTime ?? "—"}
                </span>
              </div>
            );
          })}
        </div>
      </PaperCard>
    </>
  );
}
