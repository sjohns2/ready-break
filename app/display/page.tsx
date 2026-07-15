"use client";

// Break-room TV view. Follows the huddle's liveSection in real time (a
// manager drives it from /admin), with big typography meant to be read from
// across the room. With no live section set it shows the agenda + sign-in QR.
// Read-only and unauthenticated: it only ever shows published huddles — the
// same content every phone in the room can already see.

import { useEffect, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { Badge } from "@/components/ui/badge";
import { SignInQRCode } from "../../components/QRCode";
import {
  localDateString,
  SECTION_EMOJI,
  SECTION_IDS,
  SECTION_LABELS,
  TRAINING_KIND_LABELS,
  type SectionId,
} from "../../convex/lib/huddle";

type Huddle = Doc<"huddles">;

function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

// Which sections have content, in run-of-show order — the agenda slide.
function sectionsWithContent(h: Huddle): SectionId[] {
  return SECTION_IDS.filter((s) => {
    switch (s) {
      case "icebreaker":
        return !!h.icebreakerQuestion;
      case "recognition":
        return h.recognitions.length > 0;
      case "numbers":
        return h.numbers.kpis.length > 0 || !!h.numbers.recapNotes;
      case "announcements":
        return h.announcements.length > 0;
      case "training":
        return !!h.training;
      case "assignments":
        return h.assignments.length > 0;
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
  const answers = useQuery(
    api.huddles.listIcebreakerAnswers,
    huddle ? { huddleId: huddle._id } : "skip",
  );

  if (!today || huddle === undefined) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="text-2xl text-muted-foreground">Loading…</p>
      </main>
    );
  }

  if (!huddle) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-10 text-center">
        <div className="font-display text-6xl font-bold text-primary">🏈 Ready? Break!</div>
        <p className="text-2xl font-semibold text-muted-foreground">
          {formatDate(today)} — today&apos;s huddle isn&apos;t posted yet.
        </p>
        <SignInQRCode size={200} />
        <p className="text-lg font-semibold text-muted-foreground">Scan to sign in on your phone</p>
      </main>
    );
  }

  const live = huddle.liveSection as SectionId | undefined;

  return (
    <main className="flex min-h-screen flex-col p-10">
      <header className="mb-8 flex items-end justify-between">
        <div>
          <div className="font-display text-5xl font-bold text-primary">🏈 Ready? Break!</div>
          <p className="mt-1 text-2xl font-semibold text-muted-foreground">{formatDate(huddle.date)}</p>
        </div>
        {live && (
          <div className="text-right">
            <p className="font-display text-3xl font-semibold">
              {SECTION_EMOJI[live]} {SECTION_LABELS[live]}
            </p>
          </div>
        )}
      </header>

      <div className="flex-1">
        {!live && <AgendaSlide huddle={huddle} />}
        {live === "icebreaker" && (
          <Slide>
            <p className="font-display text-5xl font-semibold leading-tight">
              {huddle.icebreakerQuestion ?? "No icebreaker today."}
            </p>
            <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
              {(answers ?? []).map((a) => (
                <div key={a.answerId} className="rounded-3xl bg-card p-5 shadow-[var(--shadow-card)]">
                  <p className="font-display text-xl font-semibold text-primary-soft">{a.name}</p>
                  <p className="mt-1 text-2xl leading-snug">{a.answer}</p>
                </div>
              ))}
              {(answers ?? []).length === 0 && (
                <p className="text-2xl text-muted-foreground">
                  Answers show up here live — get your phones out! 📱
                </p>
              )}
            </div>
          </Slide>
        )}
        {live === "recognition" && (
          <Slide>
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {huddle.recognitions.map((r, i) => (
                <div key={i} className="rounded-3xl bg-teal-tint p-6">
                  <p className="font-display text-3xl font-semibold">👏 {r.to}</p>
                  {r.from && <p className="mt-1 text-xl text-muted-foreground">from {r.from}</p>}
                  <p className="mt-2 text-2xl leading-snug">{r.message}</p>
                </div>
              ))}
              {huddle.recognitions.length === 0 && (
                <p className="text-2xl text-muted-foreground">No shout-outs yet — send one from your phone!</p>
              )}
            </div>
          </Slide>
        )}
        {live === "numbers" && (
          <Slide>
            <table className="w-full text-3xl">
              <thead>
                <tr className="text-left text-xl font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="pb-4">KPI</th>
                  <th className="pb-4">Yesterday</th>
                  <th className="pb-4">Today&apos;s goal</th>
                </tr>
              </thead>
              <tbody>
                {huddle.numbers.kpis.map((k, i) => (
                  <tr key={i} className="border-t-2 border-border-soft">
                    <td className="py-4 font-display font-semibold">{k.label}</td>
                    <td className="py-4">{k.yesterday ?? "—"}</td>
                    <td className="py-4 font-display font-bold text-primary-soft">{k.goal ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {huddle.numbers.recapNotes && (
              <p className="mt-6 whitespace-pre-wrap text-2xl text-muted-foreground">{huddle.numbers.recapNotes}</p>
            )}
          </Slide>
        )}
        {live === "announcements" && (
          <Slide>
            <div className="space-y-4">
              {huddle.announcements.map((a, i) => (
                <div key={i} className="rounded-3xl bg-card p-6 shadow-[var(--shadow-card)]">
                  <p className="font-display text-3xl font-semibold">
                    📣 {a.title}
                    {a.tag && <Badge className="ml-3 rounded-full text-sm align-middle">{a.tag}</Badge>}
                  </p>
                  {a.body && <p className="mt-2 whitespace-pre-wrap text-2xl leading-snug">{a.body}</p>}
                </div>
              ))}
            </div>
          </Slide>
        )}
        {live === "training" && huddle.training && (
          <Slide>
            <p className="font-display text-4xl font-semibold">
              🎓 {huddle.training.title}{" "}
              <Badge className="ml-2 rounded-full align-middle text-lg">
                {TRAINING_KIND_LABELS[huddle.training.kind] ?? huddle.training.kind}
              </Badge>
            </p>
            {huddle.training.notes && (
              <p className="mt-4 whitespace-pre-wrap text-2xl text-muted-foreground">{huddle.training.notes}</p>
            )}
            {huddle.training.groups.length > 0 && (
              <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
                {huddle.training.groups.map((g, i) => (
                  <div key={i} className="rounded-3xl bg-amber-tint p-6">
                    <p className="font-display text-2xl font-semibold text-amber-ink">{g.name}</p>
                    <p className="mt-2 text-2xl">{g.members.join(", ")}</p>
                  </div>
                ))}
              </div>
            )}
          </Slide>
        )}
        {live === "assignments" && (
          <Slide>
            <table className="w-full text-3xl">
              <thead>
                <tr className="text-left text-xl font-semibold uppercase tracking-wide text-muted-foreground">
                  <th className="pb-4">Teammate</th>
                  <th className="pb-4">Zone</th>
                  <th className="pb-4">Break</th>
                </tr>
              </thead>
              <tbody>
                {huddle.assignments.map((r, i) => (
                  <tr key={i} className="border-t-2 border-border-soft">
                    <td className="py-3 font-display font-semibold">{r.name}</td>
                    <td className="py-3">{r.zone}</td>
                    <td className="py-3">{r.breakTime ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Slide>
        )}
      </div>
    </main>
  );
}

function Slide({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto w-full max-w-6xl">{children}</div>;
}

function AgendaSlide({ huddle }: { huddle: Huddle }) {
  const agenda = sectionsWithContent(huddle);
  return (
    <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-12">
      <div>
        <p className="font-display text-4xl font-semibold">Today&apos;s huddle</p>
        <ul className="mt-6 space-y-4">
          {agenda.map((s) => (
            <li key={s} className="font-display text-3xl font-semibold">
              {SECTION_EMOJI[s]} {SECTION_LABELS[s]}
            </li>
          ))}
          {agenda.length === 0 && (
            <li className="text-2xl text-muted-foreground">Nothing on the agenda yet.</li>
          )}
        </ul>
      </div>
      <div className="text-center">
        <SignInQRCode size={220} />
        <p className="mt-3 text-xl font-semibold text-muted-foreground">
          Scan to follow along on your phone
        </p>
      </div>
    </div>
  );
}
