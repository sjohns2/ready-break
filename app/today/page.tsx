"use client";

// The Board — employee feed (per ui_kits/break-room/index.html):
// header + day pill, theme switcher, question card first, STUFF WORTH
// KNOWING, HUMANS BEING GREAT, the trivia slab when a game is live, and the
// archive for anyone who missed a day.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Badge, BoardButton, BoardModal, SectionLabel, TextField } from "@/components/board/core";
import { PaperCard, Slab, SlabChip } from "@/components/board/pieces";
import { AppScene, ThemeSwitcher, Wordmark } from "@/components/board/scene";
import {
  AnnouncementsSection,
  AssignmentsSection,
  NumbersSection,
  QuestionCard,
  TrainingSection,
  weekdayOf,
} from "@/components/HuddleBoard";
import { errorMessage } from "@/lib/errors";
import { localDateString } from "../../convex/lib/huddle";

function prettyDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

export default function TodayPage() {
  const router = useRouter();
  const [employeeId, setEmployeeId] = useState<Id<"employees"> | null>(null);
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    const id = localStorage.getItem("employeeId") as Id<"employees"> | null;
    if (!id) {
      router.replace("/");
      return;
    }
    setEmployeeId(id);
    setToday(localDateString(new Date()));
  }, [router]);

  const employee = useQuery(api.access.getEmployee, employeeId ? { employeeId } : "skip");
  const huddle = useQuery(api.huddles.getForDate, today ? { date: today } : "skip");
  const archive = useQuery(api.huddles.listPublished, today ? { until: today } : "skip");
  const shoutouts = useQuery(api.shoutouts.listApproved, { limit: 3 }) ?? [];
  const trivia = useQuery(api.trivia.live);
  const clap = useMutation(api.shoutouts.clap);
  const submitShoutout = useMutation(api.shoutouts.submit);

  const [composerOpen, setComposerOpen] = useState(false);
  const [soTo, setSoTo] = useState("");
  const [soMsg, setSoMsg] = useState("");
  const [soSending, setSoSending] = useState(false);

  useEffect(() => {
    if (employeeId && employee === null) {
      localStorage.removeItem("employeeId");
      router.replace("/");
    }
  }, [employee, employeeId, router]);

  if (!employeeId || !today || employee === undefined) {
    return (
      <AppScene>
        <main style={{ maxWidth: 390, margin: "0 auto", minHeight: "100vh", display: "grid", placeItems: "center" }}>
          <span style={{ font: "var(--text-sub)", color: "var(--text-on-scene)" }}>Loading the Board…</span>
        </main>
      </AppScene>
    );
  }
  if (!employee) return null;

  const pastHuddles = (archive ?? []).filter((h) => h.date !== today);

  async function sendShoutout() {
    // The busy guard matters: a double-tap would file the shout-out twice
    // into the approvals queue.
    if (!soTo.trim() || !soMsg.trim() || !today || soSending) return;
    setSoSending(true);
    try {
      await submitShoutout({ employeeId: employee!._id, to: soTo, message: soMsg, date: today });
      toast.success("Sent! A manager gives it the nod before it hits the Board 👍");
      setComposerOpen(false);
      setSoTo("");
      setSoMsg("");
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Couldn't send it."));
    } finally {
      setSoSending(false);
    }
  }

  return (
    <AppScene>
      <main style={{ maxWidth: 390, margin: "0 auto", minHeight: "100vh", padding: "14px 18px 32px" }}>
        <h1 className="sr-only">Ready? Break! — today&apos;s huddle</h1>
        {/* Header */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Wordmark />
          <Badge variant="pill">{weekdayOf(today).slice(0, 3)} · {employee.firstName.toUpperCase()}</Badge>
        </div>

        {/* Theme switcher */}
        <ThemeSwitcher style={{ marginTop: 12 }} />

        {huddle === undefined ? (
          <PaperCard style={{ marginTop: 16 }}>
            <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>Loading…</span>
          </PaperCard>
        ) : huddle ? (
          <>
            <div style={{ marginTop: 16 }}>
              <QuestionCard huddle={huddle} employee={employee} live />
            </div>
            <AnnouncementsSection huddle={huddle} postedBy="your manager" />
          </>
        ) : (
          <PaperCard style={{ marginTop: 16, textAlign: "center" }}>
            <div style={{ fontSize: 30 }}>🕗</div>
            <div style={{ font: "var(--text-title)", marginTop: 6 }}>No huddle on the Board yet.</div>
            <div style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginTop: 3 }}>
              Check back after the morning meeting — or catch up on a past one below.
            </div>
          </PaperCard>
        )}

        {/* Shout-outs */}
        <SectionLabel as="h2" style={{ margin: "18px 0 9px" }}>HUMANS BEING GREAT</SectionLabel>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {shoutouts.map((s) => {
            const clapped = s.clappedBy.includes(employee._id);
            return (
              <Slab key={s.shoutoutId} variant="social">
                <div style={{ font: "var(--text-quote)" }}>&ldquo;{s.message}&rdquo;</div>
                <div style={{ display: "flex", gap: 8, marginTop: 8, alignItems: "center" }}>
                  <SlabChip>{s.to.toUpperCase()}</SlabChip>
                  <span style={{ font: "var(--text-sub)", opacity: 0.85 }}>from {s.from}</span>
                  <SlabChip
                    inverted
                    style={{ marginLeft: "auto" }}
                    disabled={clapped}
                    ariaPressed={clapped}
                    ariaLabel={clapped ? `You clapped for ${s.to}` : `Clap for ${s.to}`}
                    onClick={
                      clapped
                        ? undefined
                        : () => void clap({ employeeId: employee._id, shoutoutId: s.shoutoutId }).catch(() => {})
                    }
                  >
                    👏 {s.claps}{clapped ? " ✓" : ""}
                  </SlabChip>
                </div>
              </Slab>
            );
          })}
          {shoutouts.length === 0 && (
            <PaperCard size="row">
              <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>
                Nothing here yet — know someone who crushed it?
              </span>
            </PaperCard>
          )}
          <BoardButton variant="paper" size="sm" onClick={() => setComposerOpen(true)} style={{ alignSelf: "flex-start" }}>
            📣 GIVE A SHOUT-OUT
          </BoardButton>
        </div>

        {/* Trivia slab — only when a game is live */}
        {trivia && (
          <Slab variant="feature" style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 18 }}>
            <div style={{ flex: 1 }}>
              <div style={{ font: "var(--text-title)" }}>TRIVIA TIME 🧠</div>
              <div style={{ font: "var(--text-sub)", color: "var(--slab-feature-sub)" }}>
                Q{trivia.questionIndex + 1} of {trivia.questionCount} · live right now
              </div>
            </div>
            <Link href="/trivia" style={{ textDecoration: "none" }}>
              <BoardButton variant="feature" size="sm">PLAY</BoardButton>
            </Link>
          </Slab>
        )}

        {/* The rest of the huddle */}
        {huddle && (
          <>
            <NumbersSection huddle={huddle} />
            <TrainingSection huddle={huddle} />
            <AssignmentsSection huddle={huddle} employee={employee} />
          </>
        )}

        {/* Archive */}
        {pastHuddles.length > 0 && (
          <>
            <SectionLabel as="h2" style={{ margin: "18px 0 9px" }}>MISSED A DAY?</SectionLabel>
            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {pastHuddles.map((h) => (
                <Link key={h.huddleId} href={`/huddle/${h.huddleId}`} style={{ textDecoration: "none" }}>
                  <PaperCard size="row" interactive>
                    <div style={{ font: "var(--text-title)" }}>{prettyDate(h.date)}</div>
                    <div style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>
                      {[
                        h.icebreakerQuestion ? "🧊 icebreaker" : null,
                        h.announcementCount > 0 ? `📣 ${h.announcementCount} worth knowing` : null,
                        h.trainingTitle ? `🎓 ${h.trainingTitle}` : null,
                      ].filter(Boolean).join(" · ") || "huddle notes"}
                    </div>
                  </PaperCard>
                </Link>
              ))}
            </div>
          </>
        )}

        {/* Sign out */}
        <div style={{ marginTop: 24, textAlign: "center" }}>
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem("employeeId");
              router.replace("/");
            }}
            style={{ font: "var(--text-sub)", fontFamily: "var(--font-display)", color: "var(--text-section)", textDecoration: "underline", cursor: "pointer", background: "none", border: "none", padding: "8px 12px" }}
          >
            sign out
          </button>
        </div>

        {/* Shout-out composer */}
        {composerOpen && (
          <BoardModal kicker="SHOUT-OUT" title="Who's been great?" onClose={() => setComposerOpen(false)}>
            <form
              style={{ display: "flex", flexDirection: "column", gap: 9 }}
              onSubmit={(e) => { e.preventDefault(); void sendShoutout(); }}
            >
              <TextField placeholder="Teammate's name" ariaLabel="Who are you shouting out?" value={soTo} onChange={setSoTo} required />
              <TextField placeholder="What did they do? (quoted verbatim)" ariaLabel="What did they do?" value={soMsg} onChange={setSoMsg} maxLength={280} required />
              <div style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>
                A manager approves it before it hits the Board.
              </div>
              <BoardButton type="submit" disabled={soSending}>SEND</BoardButton>
            </form>
          </BoardModal>
        )}
      </main>
    </AppScene>
  );
}
