"use client";

// Section-by-section huddle editor. Each section card edits local state and
// saves independently via huddles.update (a partial patch), so a half-typed
// zone chart never clobbers the icebreaker. Row-based sections (KPIs,
// announcements, shout-outs, groups, assignments) use simple add/remove rows.

import { useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/errors";
import { SECTION_EMOJI, SECTION_LABELS } from "../../convex/lib/huddle";

type Huddle = Doc<"huddles">;
type RosterEntry = {
  employeeId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  active: boolean;
};

type Recognition = { to: string; from?: string; message: string };
type Kpi = { label: string; yesterday?: string; goal?: string };
type Announcement = { title: string; body?: string; tag?: "ops" | "career" | "promo" };
type Group = { name: string; members: string[] };
type Assignment = { employeeCode?: string; name: string; zone: string; breakTime?: string };
type TrainingKind = "video" | "slides" | "pdf" | "kahoot" | "activity";

const selectClass =
  "h-9 rounded-2xl border border-input bg-transparent px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const textareaClass =
  "w-full rounded-2xl border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

function SectionEditorCard({
  section,
  description,
  onSave,
  children,
}: {
  section: keyof typeof SECTION_LABELS;
  description?: string;
  onSave: () => void;
  children: React.ReactNode;
}) {
  return (
    <Card className="rounded-3xl">
      <CardHeader>
        <CardTitle className="text-base">
          {SECTION_EMOJI[section]} {SECTION_LABELS[section]}
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-3">
        {children}
        <Button type="button" size="sm" className="rounded-2xl font-display font-semibold" onClick={onSave}>
          Save {SECTION_LABELS[section].toLowerCase()}
        </Button>
      </CardContent>
    </Card>
  );
}

export function HuddleEditor({
  adminId,
  huddle,
  roster,
}: {
  adminId: Id<"admins">;
  huddle: Huddle;
  roster: RosterEntry[];
}) {
  const update = useMutation(api.huddles.update);

  const [question, setQuestion] = useState(huddle.icebreakerQuestion ?? "");
  const [recognitions, setRecognitions] = useState<Recognition[]>(huddle.recognitions);
  const [recapNotes, setRecapNotes] = useState(huddle.numbers.recapNotes ?? "");
  const [kpis, setKpis] = useState<Kpi[]>(huddle.numbers.kpis);
  const [announcements, setAnnouncements] = useState<Announcement[]>(huddle.announcements);
  const [hasTraining, setHasTraining] = useState(!!huddle.training);
  const [trainingKind, setTrainingKind] = useState<TrainingKind>(huddle.training?.kind ?? "activity");
  const [trainingTitle, setTrainingTitle] = useState(huddle.training?.title ?? "");
  const [trainingUrl, setTrainingUrl] = useState(huddle.training?.url ?? "");
  const [trainingNotes, setTrainingNotes] = useState(huddle.training?.notes ?? "");
  const [groups, setGroups] = useState<Group[]>(huddle.training?.groups ?? []);
  const [assignments, setAssignments] = useState<Assignment[]>(huddle.assignments);

  async function save(patch: Parameters<typeof update>[0]["patch"], label: string) {
    try {
      await update({ adminId, huddleId: huddle._id, patch });
      toast.success(`${label} saved.`);
    } catch (err: unknown) {
      toast.error(errorMessage(err, `Couldn't save ${label.toLowerCase()}.`));
    }
  }

  const activeRoster = roster.filter((r) => r.active);

  return (
    <div className="space-y-3">
      <SectionEditorCard
        section="icebreaker"
        description="Employees answer from their phones; answers stream onto the TV."
        onSave={() => save({ icebreakerQuestion: question }, "Icebreaker")}
      >
        <Input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="What 3 things would you want on a deserted island, and why?"
        />
      </SectionEditorCard>

      <SectionEditorCard
        section="recognition"
        description="Seed shout-outs here; employees can add their own from their phones."
        onSave={() => save({ recognitions }, "Shout-outs")}
      >
        {recognitions.map((r, i) => (
          <div key={i} className="flex items-start gap-2">
            <div className="grid flex-1 grid-cols-2 gap-2">
              <Input
                value={r.to}
                onChange={(e) => setRecognitions(rows => rows.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)))}
                placeholder="Who"
              />
              <Input
                value={r.from ?? ""}
                onChange={(e) => setRecognitions(rows => rows.map((x, j) => (j === i ? { ...x, from: e.target.value || undefined } : x)))}
                placeholder="From (optional)"
              />
              <Input
                className="col-span-2"
                value={r.message}
                onChange={(e) => setRecognitions(rows => rows.map((x, j) => (j === i ? { ...x, message: e.target.value } : x)))}
                placeholder="For what?"
              />
            </div>
            <RemoveRow onClick={() => setRecognitions(rows => rows.filter((_, j) => j !== i))} />
          </div>
        ))}
        <AddRow label="Add shout-out" onClick={() => setRecognitions(rows => [...rows, { to: "", message: "" }])} />
      </SectionEditorCard>

      <SectionEditorCard
        section="numbers"
        description="Yesterday's results and today's goals — free text, any units."
        onSave={() =>
          save(
            {
              numbers: {
                recapNotes: recapNotes.trim() || undefined,
                kpis: kpis.filter((k) => k.label.trim()),
              },
            },
            "Numbers",
          )
        }
      >
        {kpis.map((k, i) => (
          <div key={i} className="flex items-center gap-2">
            <Input
              value={k.label}
              onChange={(e) => setKpis(rows => rows.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))}
              placeholder="KPI (Sales, UPT…)"
            />
            <Input
              value={k.yesterday ?? ""}
              onChange={(e) => setKpis(rows => rows.map((x, j) => (j === i ? { ...x, yesterday: e.target.value || undefined } : x)))}
              placeholder="Yesterday"
            />
            <Input
              value={k.goal ?? ""}
              onChange={(e) => setKpis(rows => rows.map((x, j) => (j === i ? { ...x, goal: e.target.value || undefined } : x)))}
              placeholder="Goal"
            />
            <RemoveRow onClick={() => setKpis(rows => rows.filter((_, j) => j !== i))} />
          </div>
        ))}
        <AddRow label="Add KPI" onClick={() => setKpis(rows => [...rows, { label: "" }])} />
        <div>
          <Label htmlFor="recap">Recap notes</Label>
          <textarea
            id="recap"
            value={recapNotes}
            onChange={(e) => setRecapNotes(e.target.value)}
            rows={2}
            className={textareaClass}
            placeholder="Great push on loyalty sign-ups yesterday…"
          />
        </div>
      </SectionEditorCard>

      <SectionEditorCard
        section="announcements"
        description="Parking, internships, promos — tag them so the cards read at a glance."
        onSave={() => save({ announcements: announcements.filter((a) => a.title.trim()) }, "Announcements")}
      >
        {announcements.map((a, i) => (
          <div key={i} className="flex items-start gap-2">
            <div className="grid flex-1 gap-2">
              <div className="flex gap-2">
                <Input
                  value={a.title}
                  onChange={(e) => setAnnouncements(rows => rows.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
                  placeholder="Title"
                />
                <select
                  className={selectClass}
                  value={a.tag ?? ""}
                  onChange={(e) =>
                    setAnnouncements(rows =>
                      rows.map((x, j) =>
                        j === i ? { ...x, tag: (e.target.value || undefined) as Announcement["tag"] } : x,
                      ),
                    )
                  }
                >
                  <option value="">no tag</option>
                  <option value="ops">store ops</option>
                  <option value="career">careers</option>
                  <option value="promo">promo</option>
                </select>
              </div>
              <Input
                value={a.body ?? ""}
                onChange={(e) => setAnnouncements(rows => rows.map((x, j) => (j === i ? { ...x, body: e.target.value || undefined } : x)))}
                placeholder="Details (optional)"
              />
            </div>
            <RemoveRow onClick={() => setAnnouncements(rows => rows.filter((_, j) => j !== i))} />
          </div>
        ))}
        <AddRow label="Add announcement" onClick={() => setAnnouncements(rows => [...rows, { title: "" }])} />
      </SectionEditorCard>

      <SectionEditorCard
        section="training"
        description="Link a video/slides/PDF/Kahoot, or describe an activity. Add groups to split the team."
        onSave={() =>
          save(
            {
              training: hasTraining && trainingTitle.trim()
                ? {
                    kind: trainingKind,
                    title: trainingTitle.trim(),
                    url: trainingUrl.trim() || undefined,
                    notes: trainingNotes.trim() || undefined,
                    groups: groups
                      .filter((g) => g.name.trim())
                      .map((g) => ({ name: g.name.trim(), members: g.members.filter(Boolean) })),
                  }
                : null,
            },
            "Training",
          )
        }
      >
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={hasTraining} onChange={(e) => setHasTraining(e.target.checked)} />
          Training today
        </label>
        {hasTraining && (
          <>
            <div className="flex gap-2">
              <select className={selectClass} value={trainingKind} onChange={(e) => setTrainingKind(e.target.value as TrainingKind)}>
                <option value="video">video</option>
                <option value="slides">slides</option>
                <option value="pdf">pdf</option>
                <option value="kahoot">kahoot</option>
                <option value="activity">activity</option>
              </select>
              <Input value={trainingTitle} onChange={(e) => setTrainingTitle(e.target.value)} placeholder="Title" />
            </div>
            <Input value={trainingUrl} onChange={(e) => setTrainingUrl(e.target.value)} placeholder="Link (optional — video, slides, Kahoot…)" />
            <textarea
              value={trainingNotes}
              onChange={(e) => setTrainingNotes(e.target.value)}
              rows={2}
              className={textareaClass}
              placeholder="Notes (optional)"
            />
            {groups.map((g, i) => (
              <div key={i} className="flex items-center gap-2">
                <Input
                  className="max-w-40"
                  value={g.name}
                  onChange={(e) => setGroups(rows => rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                  placeholder="Group name"
                />
                <Input
                  value={g.members.join(", ")}
                  onChange={(e) =>
                    setGroups(rows =>
                      rows.map((x, j) =>
                        j === i ? { ...x, members: e.target.value.split(",").map((s) => s.trim()) } : x,
                      ),
                    )
                  }
                  placeholder="Members, comma-separated"
                />
                <RemoveRow onClick={() => setGroups(rows => rows.filter((_, j) => j !== i))} />
              </div>
            ))}
            <AddRow label="Add group" onClick={() => setGroups(rows => [...rows, { name: `Group ${groups.length + 1}`, members: [] }])} />
          </>
        )}
      </SectionEditorCard>

      <SectionEditorCard
        section="assignments"
        description="Pick from the roster (their phone highlights their row) or type any name."
        onSave={() =>
          save(
            {
              assignments: assignments
                .filter((a) => a.name.trim() && a.zone.trim())
                .map((a) => ({ ...a, breakTime: a.breakTime?.trim() || undefined })),
            },
            "Zones & breaks",
          )
        }
      >
        {assignments.map((a, i) => (
          <div key={i} className="flex items-center gap-2">
            <select
              className={`${selectClass} max-w-36`}
              value={a.employeeCode ?? ""}
              onChange={(e) => {
                const code = e.target.value || undefined;
                const emp = activeRoster.find((r) => r.employeeCode === code);
                setAssignments(rows =>
                  rows.map((x, j) =>
                    j === i
                      ? { ...x, employeeCode: code, name: emp ? `${emp.firstName} ${emp.lastName}` : x.name }
                      : x,
                  ),
                );
              }}
            >
              <option value="">custom…</option>
              {activeRoster.map((r) => (
                <option key={r.employeeId} value={r.employeeCode}>
                  {r.firstName} {r.lastName}
                </option>
              ))}
            </select>
            {!a.employeeCode && (
              <Input
                value={a.name}
                onChange={(e) => setAssignments(rows => rows.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                placeholder="Name"
              />
            )}
            <Input
              value={a.zone}
              onChange={(e) => setAssignments(rows => rows.map((x, j) => (j === i ? { ...x, zone: e.target.value } : x)))}
              placeholder="Zone"
            />
            <Input
              className="max-w-28"
              value={a.breakTime ?? ""}
              onChange={(e) => setAssignments(rows => rows.map((x, j) => (j === i ? { ...x, breakTime: e.target.value } : x)))}
              placeholder="Break"
            />
            <RemoveRow onClick={() => setAssignments(rows => rows.filter((_, j) => j !== i))} />
          </div>
        ))}
        <AddRow label="Add row" onClick={() => setAssignments(rows => [...rows, { name: "", zone: "" }])} />
      </SectionEditorCard>
    </div>
  );
}

function AddRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" className="rounded-2xl" onClick={onClick}>
      <Plus className="mr-1 size-4" /> {label}
    </Button>
  );
}

function RemoveRow({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="icon" aria-label="Remove row" className="shrink-0 rounded-2xl" onClick={onClick}>
      <Trash2 className="size-4" />
    </Button>
  );
}
