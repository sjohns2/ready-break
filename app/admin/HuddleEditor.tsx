"use client";

// Board tab: create huddles days ahead, edit them section by section, and
// publish. Each section saves independently via huddles.update — a
// half-typed zone chart never clobbers the icebreaker.

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Doc, Id } from "../../convex/_generated/dataModel";
import { Badge, BoardButton, SectionLabel, TextArea, TextField } from "@/components/board/core";
import { PaperCard } from "@/components/board/pieces";
import { errorMessage } from "@/lib/errors";
import { localDateString } from "../../convex/lib/huddle";

type Huddle = Doc<"huddles">;
type Kpi = { label: string; yesterday?: string; goal?: string };
type Announcement = Huddle["announcements"][number];
type Group = { name: string; members: string[] };
type Assignment = { employeeCode?: string; name: string; zone: string; breakTime?: string };
type TrainingKind = "video" | "slides" | "pdf" | "kahoot" | "activity";

const selectStyle: React.CSSProperties = {
  background: "var(--paper-2)",
  border: "var(--border-row)",
  borderRadius: "var(--radius-field)",
  padding: "9px 10px",
  font: "600 13px var(--font-display)",
  color: "var(--ink-on-paper)",
  outline: "none",
};

function RowButton({ children, onClick, ariaLabel }: { children: React.ReactNode; onClick: () => void; ariaLabel?: string }) {
  return <BoardButton variant="paper" size="sm" onClick={onClick} ariaLabel={ariaLabel}>{children}</BoardButton>;
}

export function HuddlesTab({ adminId }: { adminId: Id<"admins"> }) {
  const huddles = useQuery(api.huddles.listAll, { adminId }) ?? [];
  const create = useMutation(api.huddles.create);
  const setStatus = useMutation(api.huddles.setStatus);
  const removeHuddle = useMutation(api.huddles.remove);

  const today = localDateString(new Date());
  const [newDate, setNewDate] = useState(today);
  const [editingId, setEditingId] = useState<Id<"huddles"> | null>(null);

  return (
    <>
      <PaperCard>
        <SectionLabel on="question">NEW HUDDLE</SectionLabel>
        <form
          style={{ display: "flex", gap: 8, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}
          onSubmit={(e) => {
            e.preventDefault();
            void create({ adminId, date: newDate })
              .then((r) => { setEditingId(r.huddleId); toast.success(`Huddle created for ${newDate} — draft until you publish.`); })
              .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't create it.")));
          }}
        >
          <input
            type="date"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            style={{ ...selectStyle, colorScheme: "light" }}
            required
          />
          <BoardButton type="submit" size="sm">+ CREATE</BoardButton>
          <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>
            set up as many days ahead as you like
          </span>
        </form>
      </PaperCard>

      {huddles.map((h) => (
        <PaperCard key={h._id}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ font: "var(--text-title)" }}>{h.date}</span>
            {h.date === today && <Badge variant="live">TODAY</Badge>}
            <Badge variant={h.status === "published" ? "new" : "chip"}>{h.status}</Badge>
            <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
              <RowButton ariaLabel={editingId === h._id ? "Close editor" : `Edit huddle ${h.date}`} onClick={() => setEditingId(editingId === h._id ? null : h._id)}>
                {editingId === h._id ? "CLOSE" : "✏️ EDIT"}
              </RowButton>
              <RowButton
                onClick={() =>
                  void setStatus({ adminId, huddleId: h._id, status: h.status === "published" ? "draft" : "published" })
                    .then(() => toast.success(h.status === "published" ? "Unpublished." : "Published! 🎉"))
                    .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't update.")))
                }
              >
                {h.status === "published" ? "UNPUBLISH" : "▶ PUBLISH"}
              </RowButton>
              <RowButton
                onClick={() => {
                  if (!window.confirm(`Delete the ${h.date} huddle? This can't be undone.`)) return;
                  void removeHuddle({ adminId, huddleId: h._id })
                    .then(() => { if (editingId === h._id) setEditingId(null); toast.success("Deleted."); })
                    .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't delete.")));
                }}
                ariaLabel={`Delete huddle ${h.date}`}
              >
                🗑
              </RowButton>
            </span>
          </div>
          {editingId === h._id && <HuddleEditor adminId={adminId} huddle={h} />}
        </PaperCard>
      ))}
      {huddles.length === 0 && (
        <PaperCard size="row">
          <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>No huddles yet — create the first one above.</span>
        </PaperCard>
      )}
    </>
  );
}

function Section({ label, hint, onSave, children }: {
  label: string;
  hint?: string;
  onSave: () => void;
  children: React.ReactNode;
}) {
  return (
    <div style={{ border: "var(--border-chip)", borderRadius: "var(--radius-row)", padding: 12, marginTop: 12, background: "var(--paper)" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <SectionLabel on="question" style={{ fontSize: 11 }}>{label}</SectionLabel>
        {hint && <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>{hint}</span>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 9 }}>{children}</div>
      <BoardButton size="sm" style={{ marginTop: 10 }} onClick={onSave}>SAVE</BoardButton>
    </div>
  );
}

export function HuddleEditor({ adminId, huddle }: { adminId: Id<"admins">; huddle: Huddle }) {
  const update = useMutation(api.huddles.update);
  const roster = useQuery(api.admin.listEmployees, { adminId }) ?? [];

  const [question, setQuestion] = useState(huddle.icebreakerQuestion ?? "");
  const [recapNotes, setRecapNotes] = useState(huddle.numbers.recapNotes ?? "");
  const [kpis, setKpis] = useState<Kpi[]>(huddle.numbers.kpis);
  const [announcements, setAnnouncements] = useState<Announcement[]>(huddle.announcements);
  const [hasTraining, setHasTraining] = useState(!!huddle.training);
  const [tKind, setTKind] = useState<TrainingKind>(huddle.training?.kind ?? "activity");
  const [tTitle, setTTitle] = useState(huddle.training?.title ?? "");
  const [tUrl, setTUrl] = useState(huddle.training?.url ?? "");
  const [tNotes, setTNotes] = useState(huddle.training?.notes ?? "");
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
    <div>
      <Section label="THE QUESTION" hint="the icebreaker — always first on the Board"
        onSave={() => void save({ icebreakerQuestion: question }, "Question")}>
        <TextField placeholder="What 3 things would you want on a deserted island?" value={question} onChange={setQuestion} />
      </Section>

      <Section label="THE NUMBERS" hint="free text, any units"
        onSave={() => void save({ numbers: { recapNotes: recapNotes.trim() || undefined, kpis: kpis.filter((k) => k.label.trim()) } }, "Numbers")}>
        {kpis.map((k, i) => (
          <div key={i} style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
            <TextField placeholder="KPI (Sales, UPT…)" style={{ minWidth: 120, flex: 1 }} value={k.label}
              onChange={(v) => setKpis((rows) => rows.map((x, j) => (j === i ? { ...x, label: v } : x)))} />
            <TextField placeholder="Yesterday" value={k.yesterday ?? ""}
              onChange={(v) => setKpis((rows) => rows.map((x, j) => (j === i ? { ...x, yesterday: v || undefined } : x)))} />
            <TextField placeholder="Goal" value={k.goal ?? ""}
              onChange={(v) => setKpis((rows) => rows.map((x, j) => (j === i ? { ...x, goal: v || undefined } : x)))} />
            <RowButton ariaLabel="Remove KPI row" onClick={() => setKpis((rows) => rows.filter((_, j) => j !== i))}>✕</RowButton>
          </div>
        ))}
        <RowButton onClick={() => setKpis((rows) => [...rows, { label: "" }])}>+ KPI</RowButton>
        <TextArea placeholder="Recap notes — “great push on loyalty sign-ups yesterday…”" rows={2} value={recapNotes} onChange={setRecapNotes} />
      </Section>

      <Section label="STUFF WORTH KNOWING" hint="tile letter + kicker + the playful one-liner"
        onSave={() => void save({ announcements: announcements.filter((a) => a.title.trim()) }, "Announcements")}>
        {announcements.map((a, i) => (
          <div key={i} style={{ border: "var(--border-chip)", borderRadius: "var(--radius-field)", padding: 9, display: "flex", flexDirection: "column", gap: 7 }}>
            <div style={{ display: "flex", gap: 7 }}>
              <TextField placeholder="P" maxLength={1} style={{ width: 52, flex: "none", textAlign: "center" }} value={a.letter ?? ""}
                onChange={(v) => setAnnouncements((rows) => rows.map((x, j) => (j === i ? { ...x, letter: v || undefined } : x)))} />
              <select
                style={selectStyle}
                value={a.accent ?? ((i % 3) + 1)}
                onChange={(e) =>
                  setAnnouncements((rows) => rows.map((x, j) => (j === i ? { ...x, accent: Number(e.target.value) as 1 | 2 | 3 } : x)))
                }
              >
                <option value={1}>accent 1</option>
                <option value={2}>accent 2</option>
                <option value={3}>accent 3</option>
              </select>
              <TextField placeholder="Kicker (STORE CONTEST, FACILITIES…)" value={a.tag ?? ""}
                onChange={(v) => setAnnouncements((rows) => rows.map((x, j) => (j === i ? { ...x, tag: v || undefined } : x)))} />
              <RowButton ariaLabel="Remove announcement" onClick={() => setAnnouncements((rows) => rows.filter((_, j) => j !== i))}>✕</RowButton>
            </div>
            <TextField placeholder="Title — “Lot B closed Thu–Fri”" value={a.title}
              onChange={(v) => setAnnouncements((rows) => rows.map((x, j) => (j === i ? { ...x, title: v } : x)))} />
            <TextField placeholder="One-liner — “street parking, you'll survive”" value={a.sub ?? ""}
              onChange={(v) => setAnnouncements((rows) => rows.map((x, j) => (j === i ? { ...x, sub: v || undefined } : x)))} />
            <TextArea placeholder="The details (opens in the modal)" rows={2} value={a.body ?? ""}
              onChange={(v) => setAnnouncements((rows) => rows.map((x, j) => (j === i ? { ...x, body: v || undefined } : x)))} />
          </div>
        ))}
        <RowButton onClick={() => setAnnouncements((rows) => [...rows, { title: "" }])}>+ ANNOUNCEMENT</RowButton>
      </Section>

      <Section label="TRAINING TIME" hint="link a video / slides / PDF / Kahoot, or describe an activity"
        onSave={() =>
          void save(
            {
              training: hasTraining && tTitle.trim()
                ? {
                    kind: tKind,
                    title: tTitle.trim(),
                    url: tUrl.trim() || undefined,
                    notes: tNotes.trim() || undefined,
                    groups: groups.filter((g) => g.name.trim()).map((g) => ({ name: g.name.trim(), members: g.members.filter(Boolean) })),
                  }
                : null,
            },
            "Training",
          )
        }>
        <label style={{ display: "flex", alignItems: "center", gap: 7, font: "var(--text-sub)", fontSize: 13 }}>
          <input type="checkbox" checked={hasTraining} onChange={(e) => setHasTraining(e.target.checked)} />
          training today
        </label>
        {hasTraining && (
          <>
            <div style={{ display: "flex", gap: 7 }}>
              <select style={selectStyle} value={tKind} onChange={(e) => setTKind(e.target.value as TrainingKind)}>
                <option value="video">video</option>
                <option value="slides">slides</option>
                <option value="pdf">pdf</option>
                <option value="kahoot">kahoot</option>
                <option value="activity">activity</option>
              </select>
              <TextField placeholder="Title" value={tTitle} onChange={setTTitle} />
            </div>
            <TextField placeholder="Link (optional)" value={tUrl} onChange={setTUrl} />
            <TextArea placeholder="Notes (optional)" rows={2} value={tNotes} onChange={setTNotes} />
            {groups.map((g, i) => (
              <div key={i} style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
                <TextField placeholder="Group name" style={{ maxWidth: 150 }} value={g.name}
                  onChange={(v) => setGroups((rows) => rows.map((x, j) => (j === i ? { ...x, name: v } : x)))} />
                <TextField placeholder="Members, comma-separated" value={g.members.join(", ")}
                  onChange={(v) => setGroups((rows) => rows.map((x, j) => (j === i ? { ...x, members: v.split(",").map((s) => s.trim()) } : x)))} />
                <RowButton ariaLabel="Remove group" onClick={() => setGroups((rows) => rows.filter((_, j) => j !== i))}>✕</RowButton>
              </div>
            ))}
            <RowButton onClick={() => setGroups((rows) => [...rows, { name: `Group ${groups.length + 1}`, members: [] }])}>+ GROUP</RowButton>
          </>
        )}
      </Section>

      <Section label="ZONES & BREAKS" hint="pick from the roster so their phone flags “that's you”"
        onSave={() =>
          void save(
            {
              assignments: assignments
                .filter((a) => a.name.trim() && a.zone.trim())
                .map((a) => ({ ...a, breakTime: a.breakTime?.trim() || undefined })),
            },
            "Zones & breaks",
          )
        }>
        {assignments.map((a, i) => (
          <div key={i} style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap" }}>
            <select
              style={{ ...selectStyle, maxWidth: 150 }}
              value={a.employeeCode ?? ""}
              onChange={(e) => {
                const code = e.target.value || undefined;
                const emp = activeRoster.find((r) => r.employeeCode === code);
                setAssignments((rows) =>
                  rows.map((x, j) =>
                    j === i ? { ...x, employeeCode: code, name: emp ? `${emp.firstName} ${emp.lastName}` : x.name } : x,
                  ),
                );
              }}
            >
              <option value="">custom…</option>
              {activeRoster.map((r) => (
                <option key={r.employeeId} value={r.employeeCode}>{r.firstName} {r.lastName}</option>
              ))}
            </select>
            {!a.employeeCode && (
              <TextField placeholder="Name" style={{ maxWidth: 130 }} value={a.name}
                onChange={(v) => setAssignments((rows) => rows.map((x, j) => (j === i ? { ...x, name: v } : x)))} />
            )}
            <TextField placeholder="Zone" style={{ flex: 1, minWidth: 100 }} value={a.zone}
              onChange={(v) => setAssignments((rows) => rows.map((x, j) => (j === i ? { ...x, zone: v } : x)))} />
            <TextField placeholder="Break" style={{ maxWidth: 90 }} value={a.breakTime ?? ""}
              onChange={(v) => setAssignments((rows) => rows.map((x, j) => (j === i ? { ...x, breakTime: v } : x)))} />
            <RowButton ariaLabel="Remove assignment row" onClick={() => setAssignments((rows) => rows.filter((_, j) => j !== i))}>✕</RowButton>
          </div>
        ))}
        <RowButton onClick={() => setAssignments((rows) => [...rows, { name: "", zone: "" }])}>+ ROW</RowButton>
      </Section>
    </div>
  );
}
