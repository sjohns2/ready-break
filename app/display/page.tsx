"use client";

// Break-room big screen, Board style. When trivia is live it takes over
// (suspense tally → REVEAL, per ui_kits/break-room/trivia.html). Otherwise
// it follows the huddle's liveSection, driven from the manager panel.
// Read-only and unauthenticated: it only ever shows published content.

import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { Badge, SectionLabel } from "@/components/board/core";
import { LetterTile, PaperCard, Slab, SlabChip, TileDots } from "@/components/board/pieces";
import { RevealBar } from "@/components/board/game";
import { AppScene, PresentationFrame, Wordmark } from "@/components/board/scene";
import { SignInQRCode } from "@/components/QRCode";
import { weekdayOf } from "@/components/HuddleBoard";
import {
  localDateString,
  SECTION_EMOJI,
  SECTION_IDS,
  TRAINING_KIND_LABELS,
  type SectionId,
} from "../../convex/lib/huddle";

type Huddle = Doc<"huddles">;
const LETTERS = ["A", "B", "C", "D"];

const SLIDE_LABELS: Record<SectionId, string> = {
  icebreaker: "S QUESTION", // prefixed with the weekday at render time
  recognition: "HUMANS BEING GREAT",
  numbers: "THE NUMBERS",
  announcements: "STUFF WORTH KNOWING",
  training: "TRAINING TIME",
  assignments: "ZONES & BREAKS",
};

function slideLabel(section: SectionId, date: string): string {
  return section === "icebreaker" ? `${weekdayOf(date)}'${SLIDE_LABELS.icebreaker}` : SLIDE_LABELS[section];
}

function sectionsWithContent(h: Huddle, shoutoutCount: number): SectionId[] {
  return SECTION_IDS.filter((s) => {
    switch (s) {
      case "icebreaker": return !!h.icebreakerQuestion;
      case "recognition": return shoutoutCount > 0;
      case "numbers": return h.numbers.kpis.length > 0 || !!h.numbers.recapNotes;
      case "announcements": return h.announcements.length > 0;
      case "training": return !!h.training;
      case "assignments": return h.assignments.length > 0;
    }
  });
}

export default function DisplayPage() {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    setToday(localDateString(new Date()));
    // Re-check the date every minute so an overnight TV rolls to the new day.
    const t = setInterval(() => setToday(localDateString(new Date())), 60_000);
    return () => clearInterval(t);
  }, []);

  const huddle = useQuery(api.huddles.getForDate, today ? { date: today } : "skip");
  const answers = useQuery(api.huddles.listIcebreakerAnswers, huddle ? { huddleId: huddle._id } : "skip");
  const shoutouts = useQuery(api.shoutouts.listApproved, { limit: 6 }) ?? [];
  const teamSize = useQuery(api.access.teamSize) ?? 0;
  const trivia = useQuery(api.trivia.live);

  const shell = (children: React.ReactNode, headerRight?: React.ReactNode) => (
    <AppScene>
      <main style={{ minHeight: "100vh", padding: 36, display: "flex", flexDirection: "column", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 22 }}>
          <div style={{ transform: "scale(1.6)", transformOrigin: "left center" }}>
            <Wordmark />
          </div>
          <div style={{ marginLeft: "auto" }}>{headerRight}</div>
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>{children}</div>
      </main>
    </AppScene>
  );

  if (!today || huddle === undefined) {
    return shell(<span style={{ font: "var(--text-hero)", color: "var(--text-section)" }}>Warming up…</span>);
  }

  /* ── Trivia takes over the big screen ── */
  if (trivia) {
    const crew = Math.max(teamSize, trivia.answersIn, 1);
    const revealed = trivia.status === "revealed";
    return shell(
      <div style={{ maxWidth: 760, width: "100%", margin: "0 auto", display: "flex", flexDirection: "column", flex: 1 }}>
        <PaperCard style={{ flex: 1, display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <SectionLabel on="question">HUDDLE TRIVIA · BIG SCREEN</SectionLabel>
            <Badge variant="chip">Q{trivia.questionIndex + 1}/{trivia.questionCount} · {trivia.answersIn} of {crew} in</Badge>
          </div>
          <div style={{ font: "var(--text-hero)", fontSize: 32, textAlign: "center", margin: "26px 16px 8px" }}>{trivia.prompt}</div>
          <div style={{ font: "var(--text-sub)", fontSize: 15, color: "var(--text-muted)", textAlign: "center", marginBottom: 18 }}>
            {revealed ? "and the answer is…" : "answers coming in — no peeking 👀"}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12, margin: "0 12px" }}>
            {trivia.options.map((label, i) => (
              <RevealBar
                key={i}
                letter={LETTERS[i] ?? String(i + 1)}
                label={label}
                count={trivia.tally[i]}
                pct={Math.max(4, Math.round((trivia.tally[i] / crew) * 100))}
                correct={trivia.correctIndex === i}
                revealed={revealed}
              />
            ))}
          </div>
          <div style={{ flex: 1 }} />
          <div style={{ font: "var(--text-sub)", fontSize: 14, color: "var(--text-muted)", textAlign: "center", marginTop: 18 }}>
            {revealed ? "manager's got the next one queued up 🎛️" : "lock it in from your phone 📱"}
          </div>
        </PaperCard>
      </div>,
      <Badge variant="pill">{trivia.answersIn} LOCKED IN</Badge>,
    );
  }

  /* ── No huddle yet ── */
  if (!huddle) {
    return shell(
      <div style={{ margin: "auto", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
        <div style={{ font: "var(--text-hero)", fontSize: 34, color: "var(--text-on-scene)" }}>
          {weekdayOf(today)} — the Board opens after the huddle.
        </div>
        <SignInQRCode size={200} />
        <div style={{ font: "var(--text-title)", color: "var(--text-section)" }}>scan to sign in on your phone</div>
      </div>,
      <Badge variant="pill">{weekdayOf(today).slice(0, 3)}</Badge>,
    );
  }

  const live = huddle.liveSection as SectionId | undefined;
  const agenda = sectionsWithContent(huddle, shoutouts.length);

  return shell(
    <>
      {live && (
        <div style={{ marginBottom: 16 }}>
          <SectionLabel style={{ fontSize: 20 }}>{SECTION_EMOJI[live]} {slideLabel(live, huddle.date)}</SectionLabel>
        </div>
      )}

      {/* Agenda (no live section picked) */}
      {!live && (
        <div style={{ margin: "auto 0", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 40, maxWidth: 980, width: "100%", marginLeft: "auto", marginRight: "auto" }}>
          <div>
            <div style={{ font: "var(--text-hero)", fontSize: 34, color: "var(--text-on-scene)" }}>Today&apos;s huddle</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 22 }}>
              {agenda.map((s) => (
                <div key={s} style={{ font: "700 24px var(--font-display)", color: "var(--text-on-scene)" }}>
                  {SECTION_EMOJI[s]} {slideLabel(s, huddle.date)}
                </div>
              ))}
              {agenda.length === 0 && (
                <div style={{ font: "var(--text-title)", color: "var(--text-section)" }}>Nothing on the agenda yet.</div>
              )}
            </div>
          </div>
          <div style={{ textAlign: "center" }}>
            <SignInQRCode size={210} />
            <div style={{ font: "var(--text-title)", color: "var(--text-section)", marginTop: 10 }}>
              scan to follow along 📱
            </div>
          </div>
        </div>
      )}

      {/* Icebreaker slide: answers stream in as paper pieces */}
      {live === "icebreaker" && (
        <div style={{ maxWidth: 980, width: "100%", margin: "0 auto" }}>
          <div style={{ font: "var(--text-hero)", fontSize: 36, color: "var(--text-on-scene)" }}>
            {huddle.icebreakerQuestion}
          </div>
          <div style={{ marginTop: 10 }}>
            <TileDots total={Math.max(teamSize, answers?.length ?? 0, 1)} filled={answers?.length ?? 0} />
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 14, marginTop: 20 }}>
            {(answers ?? []).map((a) => (
              <PaperCard key={a.answerId} size="row">
                <div style={{ font: "var(--text-badge)", color: "var(--label-question)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{a.name}</div>
                <div style={{ font: "var(--text-quote)", fontSize: 17, marginTop: 4 }}>{a.answer}</div>
              </PaperCard>
            ))}
            {(answers ?? []).length === 0 && (
              <PaperCard size="row">
                <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>
                  Answers land here live — phones out! 📱
                </span>
              </PaperCard>
            )}
          </div>
        </div>
      )}

      {/* Shout-out wall */}
      {live === "recognition" && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))", gap: 16, maxWidth: 980, width: "100%", margin: "0 auto" }}>
          {shoutouts.map((s) => (
            <Slab key={s.shoutoutId} variant="social">
              <div style={{ font: "var(--text-quote)", fontSize: 19 }}>&ldquo;{s.message}&rdquo;</div>
              <div style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center" }}>
                <SlabChip>{s.to.toUpperCase()}</SlabChip>
                <span style={{ font: "var(--text-sub)", fontSize: 13, opacity: 0.85 }}>from {s.from}</span>
                <SlabChip inverted style={{ marginLeft: "auto" }}>👏 {s.claps}</SlabChip>
              </div>
            </Slab>
          ))}
          {shoutouts.length === 0 && (
            <PaperCard><span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>No shout-outs yet — send one from your phone!</span></PaperCard>
          )}
        </div>
      )}

      {/* Numbers slide */}
      {live === "numbers" && (
        <div style={{ maxWidth: 820, width: "100%", margin: "0 auto" }}>
          <PaperCard>
            <div style={{ display: "flex", font: "var(--text-label)", letterSpacing: "0.08em", textTransform: "uppercase", color: "var(--text-muted)", padding: "0 0 12px" }}>
              <span style={{ flex: 1.2 }}>KPI</span>
              <span style={{ flex: 1 }}>Yesterday</span>
              <span style={{ flex: 1 }}>Today&apos;s goal</span>
            </div>
            {huddle.numbers.kpis.map((k, i) => (
              <div key={i} style={{ display: "flex", alignItems: "baseline", padding: "13px 0", borderTop: "var(--border-chip)" }}>
                <span style={{ flex: 1.2, font: "700 24px var(--font-display)" }}>{k.label}</span>
                <span style={{ flex: 1, font: "600 22px var(--font-display)" }}>{k.yesterday ?? "—"}</span>
                <span style={{ flex: 1, font: "700 24px var(--font-display)", color: "var(--label-question)" }}>{k.goal ?? "—"}</span>
              </div>
            ))}
            {huddle.numbers.recapNotes && (
              <div style={{ font: "var(--text-body)", fontSize: 17, color: "var(--text-muted)", marginTop: 12, whiteSpace: "pre-wrap" }}>
                {huddle.numbers.recapNotes}
              </div>
            )}
          </PaperCard>
        </div>
      )}

      {/* Announcements slide */}
      {live === "announcements" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 820, width: "100%", margin: "0 auto" }}>
          {huddle.announcements.map((a, i) => (
            <PaperCard key={i}>
              <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                <LetterTile letter={(a.letter?.trim() || a.title.charAt(0)).slice(0, 1)} accent={(a.accent ?? ((i % 3) + 1)) as 1 | 2 | 3} size={44} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ font: "700 22px var(--font-display)" }}>{a.title}</div>
                  {a.sub && <div style={{ font: "var(--text-sub)", fontSize: 15, color: "var(--text-muted)" }}>{a.sub}</div>}
                </div>
                {a.tag && <Badge variant="chip">{a.tag}</Badge>}
              </div>
              {a.body && <div style={{ font: "var(--text-body)", fontSize: 16, marginTop: 10, whiteSpace: "pre-wrap" }}>{a.body}</div>}
            </PaperCard>
          ))}
        </div>
      )}

      {/* Training slide — PresentationFrame embeds slides/PDF links */}
      {live === "training" && huddle.training && (
        <div style={{ maxWidth: 880, width: "100%", margin: "0 auto" }}>
          <PresentationFrame
            title={huddle.training.title}
            fileType={TRAINING_KIND_LABELS[huddle.training.kind] ?? huddle.training.kind}
            presenter={huddle.training.notes ? undefined : "today's training"}
          >
            {huddle.training.url ? (
              <iframe src={huddle.training.url} style={{ border: 0, width: "100%", height: "100%" }} title={huddle.training.title} />
            ) : undefined}
          </PresentationFrame>
          {(huddle.training.notes || huddle.training.groups.length > 0) && (
            <PaperCard style={{ marginTop: 14 }}>
              {huddle.training.notes && <div style={{ font: "var(--text-body)", fontSize: 16, whiteSpace: "pre-wrap" }}>{huddle.training.notes}</div>}
              {huddle.training.groups.length > 0 && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 10, marginTop: huddle.training.notes ? 10 : 0 }}>
                  {huddle.training.groups.map((g, i) => (
                    <div key={i} style={{ background: "var(--paper-2)", border: "var(--border-chip)", borderRadius: "var(--radius-field)", padding: "10px 13px" }}>
                      <div style={{ font: "var(--text-badge)", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--label-question)" }}>{g.name}</div>
                      <div style={{ font: "var(--text-sub)", fontSize: 15, marginTop: 4 }}>{g.members.join(", ")}</div>
                    </div>
                  ))}
                </div>
              )}
            </PaperCard>
          )}
        </div>
      )}

      {/* Zones & breaks slide */}
      {live === "assignments" && (
        <div style={{ maxWidth: 820, width: "100%", margin: "0 auto" }}>
          <PaperCard>
            {huddle.assignments.map((r, i) => (
              <div key={i} style={{ display: "flex", alignItems: "baseline", gap: 10, padding: "11px 0", borderTop: i === 0 ? "none" : "var(--border-chip)" }}>
                <span style={{ flex: 1.2, font: "700 22px var(--font-display)" }}>{r.name}</span>
                <span style={{ flex: 1, font: "600 20px var(--font-display)" }}>{r.zone}</span>
                <span style={{ flex: 0.7, font: "600 18px var(--font-display)", color: "var(--text-muted)", textAlign: "right" }}>{r.breakTime ?? "—"}</span>
              </div>
            ))}
          </PaperCard>
        </div>
      )}
    </>,
    <Badge variant="pill">{weekdayOf(huddle.date).slice(0, 3)} {huddle.date.slice(5).replace("-", "/")}</Badge>,
  );
}
