// Huddle domain shared by the Convex backend and the frontend: section ids
// (ordering = run of show), display labels, and the validators for the
// nested section payloads stored on a huddle document.

import { v } from "convex/values";

export const SECTION_IDS = [
  "icebreaker",
  "recognition",
  "numbers",
  "announcements",
  "training",
  "assignments",
] as const;

export type SectionId = (typeof SECTION_IDS)[number];

// The Board voice: section headers are the personality carriers.
// (The icebreaker label is weekday-dependent — "TUESDAY'S QUESTION" — so
// UIs build it from the huddle date; this is the fallback wording.)
export const SECTION_LABELS: Record<SectionId, string> = {
  icebreaker: "Today's question",
  recognition: "Humans being great",
  numbers: "The numbers",
  announcements: "Stuff worth knowing",
  training: "Training time",
  assignments: "Zones & breaks",
};

export const SECTION_EMOJI: Record<SectionId, string> = {
  icebreaker: "🧊",
  recognition: "👏",
  numbers: "📈",
  announcements: "📣",
  training: "🎓",
  assignments: "🗺️",
};

export const sectionIdValidator = v.union(
  v.literal("icebreaker"),
  v.literal("recognition"),
  v.literal("numbers"),
  v.literal("announcements"),
  v.literal("training"),
  v.literal("assignments"),
);

// One KPI line: yesterday's actual and today's goal are free text so
// managers can write "$12.4k", "38 UPT", "4.6★" without unit fights.
export const kpiValidator = v.object({
  label: v.string(),
  yesterday: v.optional(v.string()),
  goal: v.optional(v.string()),
});

export const numbersValidator = v.object({
  recapNotes: v.optional(v.string()),
  kpis: v.array(kpiValidator),
});

// Announcement per The Board: a letter-tile row that opens a detail modal.
// `tag` is a free-text kicker in the design's voice ("STORE CONTEST",
// "FACILITIES", "OPPORTUNITY"); `sub` is the playful one-liner on the row
// ("street parking, you'll survive"); `letter`/`accent` style the tile
// (letter defaults to the title's first character in the UI).
export const announcementValidator = v.object({
  title: v.string(),
  sub: v.optional(v.string()),
  body: v.optional(v.string()),
  tag: v.optional(v.string()),
  letter: v.optional(v.string()),
  accent: v.optional(v.union(v.literal(1), v.literal(2), v.literal(3))),
});

export const trainingGroupValidator = v.object({
  name: v.string(),
  members: v.array(v.string()),
});

export const trainingValidator = v.object({
  kind: v.union(
    v.literal("video"),
    v.literal("slides"),
    v.literal("pdf"),
    v.literal("kahoot"),
    v.literal("activity"),
  ),
  title: v.string(),
  url: v.optional(v.string()),
  notes: v.optional(v.string()),
  groups: v.array(trainingGroupValidator),
});

export const TRAINING_KIND_LABELS: Record<string, string> = {
  video: "Video",
  slides: "Slides",
  pdf: "PDF",
  kahoot: "Kahoot",
  activity: "Activity",
};

// Zone chart row. `employeeCode` links the row to a roster employee so their
// phone can highlight "you"; name is denormalized so the chart still renders
// if the roster entry changes or the row is for a non-app person.
export const assignmentValidator = v.object({
  employeeCode: v.optional(v.string()),
  name: v.string(),
  zone: v.string(),
  breakTime: v.optional(v.string()),
});

export const HUDDLE_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Store-local calendar date for "today". Date math happens on the client
// (the store's timezone), never on the Convex server clock.
export function localDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
