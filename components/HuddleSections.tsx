"use client";

// The six huddle sections as phone-sized cards, shared by /today (interactive)
// and the archive detail view (read-only). Interactivity — answering the
// icebreaker, sending a shout-out — only mounts when `employee` is provided
// and the huddle is today's.

import { useMemo, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { ExternalLink, Send } from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Doc, Id } from "../convex/_generated/dataModel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/errors";
import {
  SECTION_EMOJI,
  SECTION_LABELS,
  TRAINING_KIND_LABELS,
} from "../convex/lib/huddle";

type Huddle = Doc<"huddles">;
type Employee = {
  _id: Id<"employees">;
  employeeCode: string;
  firstName: string;
  lastName: string;
};

const TAG_LABELS: Record<string, string> = {
  ops: "Store ops",
  career: "Careers",
  promo: "Promo",
};

function SectionCard({
  section,
  children,
}: {
  section: keyof typeof SECTION_LABELS;
  children: React.ReactNode;
}) {
  return (
    <Card className="rounded-3xl">
      <CardHeader>
        <CardTitle className="text-lg">
          {SECTION_EMOJI[section]} {SECTION_LABELS[section]}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function Icebreaker({ huddle, employee }: { huddle: Huddle; employee?: Employee }) {
  const answers = useQuery(api.huddles.listIcebreakerAnswers, { huddleId: huddle._id }) ?? [];
  const submit = useMutation(api.huddles.submitIcebreakerAnswer);
  const mine = employee ? answers.find((a) => a.employeeId === employee._id) : undefined;
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);

  if (!huddle.icebreakerQuestion) return null;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!employee || !draft.trim()) return;
    try {
      await submit({ employeeId: employee._id, huddleId: huddle._id, answer: draft });
      toast.success(mine ? "Answer updated!" : "Answer's up on the board! 🧊");
      setDraft("");
      setEditing(false);
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Couldn't save your answer."));
    }
  }

  return (
    <SectionCard section="icebreaker">
      <p className="font-display text-base font-semibold">{huddle.icebreakerQuestion}</p>
      {employee && (!mine || editing) && (
        <form className="mt-3 flex gap-2" onSubmit={send}>
          <Input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={mine ? "Update your answer…" : "Your answer…"}
            maxLength={280}
          />
          <Button type="submit" size="icon" aria-label="Send answer" className="shrink-0 rounded-2xl">
            <Send className="size-4" />
          </Button>
        </form>
      )}
      {employee && mine && !editing && (
        <div className="mt-3 rounded-2xl bg-primary-tint p-3 text-sm">
          <span className="font-semibold text-primary-soft">You said:</span> {mine.answer}{" "}
          <button
            type="button"
            className="ml-1 text-xs font-semibold underline"
            onClick={() => {
              setDraft(mine.answer);
              setEditing(true);
            }}
          >
            edit
          </button>
        </div>
      )}
      {answers.length > 0 && (
        <ul className="mt-3 space-y-2">
          {answers
            .filter((a) => !employee || a.employeeId !== employee._id)
            .map((a) => (
              <li key={a.answerId} className="rounded-2xl bg-muted p-3 text-sm">
                <span className="font-semibold">{a.name}:</span> {a.answer}
              </li>
            ))}
        </ul>
      )}
      {answers.length === 0 && !employee && (
        <p className="mt-2 text-sm text-muted-foreground">No answers yet.</p>
      )}
    </SectionCard>
  );
}

function Recognition({ huddle, employee }: { huddle: Huddle; employee?: Employee }) {
  const addRecognition = useMutation(api.huddles.addRecognition);
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState("");
  const [message, setMessage] = useState("");

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!employee) return;
    try {
      await addRecognition({ employeeId: employee._id, huddleId: huddle._id, to, message });
      toast.success("Shout-out sent! 👏");
      setTo("");
      setMessage("");
      setOpen(false);
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Couldn't send the shout-out."));
    }
  }

  if (huddle.recognitions.length === 0 && !employee) return null;

  return (
    <SectionCard section="recognition">
      {huddle.recognitions.length > 0 ? (
        <ul className="space-y-2">
          {huddle.recognitions.map((r, i) => (
            <li key={i} className="rounded-2xl bg-teal-tint p-3 text-sm">
              <span className="font-display font-semibold">👏 {r.to}</span>
              {r.from ? <span className="text-muted-foreground"> — from {r.from}</span> : null}
              <p className="mt-0.5">{r.message}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">
          No shout-outs yet — know someone who crushed it?
        </p>
      )}
      {employee &&
        (open ? (
          <form className="mt-3 space-y-2" onSubmit={send}>
            <div>
              <Label htmlFor="so-to">Who?</Label>
              <Input id="so-to" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Teammate's name" required />
            </div>
            <div>
              <Label htmlFor="so-msg">For what?</Label>
              <Input
                id="so-msg"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="They helped me close a tricky return…"
                maxLength={280}
                required
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" className="rounded-2xl font-display font-semibold">
                Send it 👏
              </Button>
              <Button type="button" variant="ghost" className="rounded-2xl" onClick={() => setOpen(false)}>
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <Button
            type="button"
            variant="outline"
            className="mt-3 w-full rounded-2xl font-display font-semibold"
            onClick={() => setOpen(true)}
          >
            Give a shout-out 📣
          </Button>
        ))}
    </SectionCard>
  );
}

function Numbers({ huddle }: { huddle: Huddle }) {
  const { numbers } = huddle;
  if (numbers.kpis.length === 0 && !numbers.recapNotes) return null;
  return (
    <SectionCard section="numbers">
      {numbers.kpis.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <th className="pb-2">KPI</th>
                <th className="pb-2">Yesterday</th>
                <th className="pb-2">Today&apos;s goal</th>
              </tr>
            </thead>
            <tbody>
              {numbers.kpis.map((k, i) => (
                <tr key={i} className="border-t border-border-soft">
                  <td className="py-2 font-semibold">{k.label}</td>
                  <td className="py-2">{k.yesterday ?? "—"}</td>
                  <td className="py-2 font-display font-semibold text-primary-soft">{k.goal ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {numbers.recapNotes && (
        <p className="mt-3 whitespace-pre-wrap text-sm text-muted-foreground">{numbers.recapNotes}</p>
      )}
    </SectionCard>
  );
}

function Announcements({ huddle }: { huddle: Huddle }) {
  if (huddle.announcements.length === 0) return null;
  return (
    <SectionCard section="announcements">
      <ul className="space-y-2">
        {huddle.announcements.map((a, i) => (
          <li key={i} className="rounded-2xl bg-muted p-3">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-semibold">{a.title}</span>
              {a.tag && (
                <Badge variant="secondary" className="rounded-full text-[10px]">
                  {TAG_LABELS[a.tag] ?? a.tag}
                </Badge>
              )}
            </div>
            {a.body && <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{a.body}</p>}
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}

function Training({ huddle }: { huddle: Huddle }) {
  const t = huddle.training;
  if (!t) return null;
  return (
    <SectionCard section="training">
      <div className="flex items-center gap-2">
        <Badge className="rounded-full">{TRAINING_KIND_LABELS[t.kind] ?? t.kind}</Badge>
        <span className="font-display font-semibold">{t.title}</span>
      </div>
      {t.notes && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{t.notes}</p>}
      {t.url && (
        <Button asChild variant="outline" className="mt-3 rounded-2xl font-display font-semibold">
          <a href={t.url} target="_blank" rel="noreferrer">
            Open {TRAINING_KIND_LABELS[t.kind] ?? "link"} <ExternalLink className="ml-1 size-4" />
          </a>
        </Button>
      )}
      {t.groups.length > 0 && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {t.groups.map((g, i) => (
            <div key={i} className="rounded-2xl bg-amber-tint p-3">
              <p className="font-display text-sm font-semibold text-amber-ink">{g.name}</p>
              <p className="mt-0.5 text-sm">{g.members.join(", ")}</p>
            </div>
          ))}
        </div>
      )}
    </SectionCard>
  );
}

function Assignments({ huddle, employee }: { huddle: Huddle; employee?: Employee }) {
  const rows = huddle.assignments;
  const mine = useMemo(
    () => (employee ? rows.find((r) => r.employeeCode === employee.employeeCode) : undefined),
    [rows, employee],
  );
  if (rows.length === 0) return null;
  return (
    <SectionCard section="assignments">
      {mine && (
        <div className="mb-3 rounded-2xl bg-primary-tint p-3 text-sm">
          <span className="font-display font-semibold text-primary-soft">You:</span>{" "}
          <span className="font-semibold">{mine.zone}</span>
          {mine.breakTime && <> · break at <span className="font-semibold">{mine.breakTime}</span></>}
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <th className="pb-2">Teammate</th>
              <th className="pb-2">Zone</th>
              <th className="pb-2">Break</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const isMe = employee && r.employeeCode === employee.employeeCode;
              return (
                <tr key={i} className={`border-t border-border-soft ${isMe ? "bg-primary-tint" : ""}`}>
                  <td className="py-2 font-semibold">
                    {r.name}
                    {isMe ? " (you)" : ""}
                  </td>
                  <td className="py-2">{r.zone}</td>
                  <td className="py-2">{r.breakTime ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </SectionCard>
  );
}

/** All six sections in run-of-show order; sections with no content render nothing. */
export function HuddleSections({ huddle, employee }: { huddle: Huddle; employee?: Employee }) {
  return (
    <div className="space-y-4">
      <Icebreaker huddle={huddle} employee={employee} />
      <Recognition huddle={huddle} employee={employee} />
      <Numbers huddle={huddle} />
      <Announcements huddle={huddle} />
      <Training huddle={huddle} />
      <Assignments huddle={huddle} employee={employee} />
    </div>
  );
}
