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

export const SECTION_LABELS: Record<SectionId, string> = {
  icebreaker: "Icebreaker",
  recognition: "Shout-outs",
  numbers: "Numbers & goals",
  announcements: "Announcements",
  training: "Training",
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

// A shout-out. `from` is empty for manager-entered recognition and carries
// the sender's name when an employee submits one from their phone.
export const recognitionValidator = v.object({
  to: v.string(),
  from: v.optional(v.string()),
  message: v.string(),
});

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

// tag drives the badge on the card: ops = store logistics (parking, busy
// days), career = internships/postings, promo = customer promotions.
export const announcementValidator = v.object({
  title: v.string(),
  body: v.optional(v.string()),
  tag: v.optional(v.union(v.literal("ops"), v.literal("career"), v.literal("promo"))),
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
