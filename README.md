# Ready? Break!

A daily team-huddle app for retail stores — the morning meeting, on every
employee's phone, with a live display for the break-room TV.
Next.js (App Router) + Convex + Tailwind v4 + shadcn/ui.

Employees scan a QR code, sign in with their **employee ID + a PIN they
choose**, and see everything from the huddle: the icebreaker (they answer
from their phone and it streams onto the TV), shout-outs, yesterday's
numbers and today's goals, announcements, the training exercise, and their
zone + break time. Anyone who missed the huddle catches up from the archive.

## The huddle, section by section

| Section | What it holds | Interactive? |
|---|---|---|
| 🧊 Icebreaker | The day's question | Employees answer from their phones; answers stream onto the TV live |
| 👏 Shout-outs | Recognition for teammates | Employees send their own from their phones |
| 📈 Numbers & goals | Yesterday's KPIs, today's goals, recap notes | — |
| 📣 Announcements | Store ops (parking on busy days), careers (internships), customer promos | — |
| 🎓 Training | Video / slides / PDF / Kahoot link or activity, plus small-group splits | — |
| 🗺️ Zones & breaks | The zone chart; each employee's own row is highlighted on their phone | — |

## Routes

```
/          employee sign-in (first-time claim: employee ID + choose a PIN)
/today     today's huddle (interactive) + recent archive
/huddle/x  read-only past huddle
/display   break-room TV view — follows the manager's live-section control
/qr        "scan to sign in" QR page
/admin     manager dashboard: huddles, roster, PIN resets, activity
```

## Files

```
convex/
  schema.ts          employees, huddles, icebreakerAnswers, admins, adminActivity
  lib/huddle.ts      section ids/labels + section payload validators (shared with frontend)
  access.ts          employee auth: claim / signIn / changePin / requestPinReset
  admin.ts           manager auth + roster + employee PIN resets + activity feed
  huddles.ts         huddle CRUD, publish, live-section control, icebreaker, shout-outs
app/
  page.tsx           employee sign-in
  today/page.tsx     employee home
  huddle/[id]/       archive detail
  display/page.tsx   TV view
  admin/page.tsx     manager dashboard (+ HuddleEditor.tsx, Roster.tsx)
components/
  HuddleSections.tsx the six sections, shared by phone + archive views
  QRCode.tsx         sign-in QR
  ui/                shadcn/ui components
```

## Setup

```bash
bun install
bunx convex dev            # creates the deployment, generates convex/_generated
# add NEXT_PUBLIC_CONVEX_URL to .env.local (printed by convex dev)
bun run dev
```

Seed manager accounts once (pass real credentials at run time; never commit
them):

```bash
bunx convex run admin:setupAdmins \
  '{"admins":[{"username":"<manager>","displayName":"<Name>","password":"<password>"}]}'
```

## Daily flow

1. **The night before (or a week ahead)** — a manager creates the huddle in
   `/admin`: icebreaker question, KPIs and goals, announcements, training,
   zone chart. It stays a **draft** (invisible to employees) until published.
2. **Morning** — publish the huddle, put `/display` on the break-room TV.
   The agenda slide shows a sign-in QR; the manager steps through sections
   with the live-control buttons and the TV follows in real time.
3. **During the huddle** — employees answer the icebreaker from their phones
   (answers appear on the TV as they land) and send shout-outs.
4. **All day** — the huddle stays on `/today` for anyone who forgot a detail
   or missed the meeting; each employee's zone/break row is highlighted.

## Auth model

- **Employees**: a manager adds them to the roster (employee ID + name).
  First sign-in claims the ID with a self-chosen 4-digit PIN
  (PBKDF2-hashed). Forgot PIN → employee requests a reset, manager issues a
  one-time temp PIN (forced change on next sign-in).
- **Managers**: username + password, seeded via `admin:setupAdmins`.
- Sessions are the document id in `localStorage` (bearer-style). Security is
  intentionally light — right-sized for one store's break room, not for
  sensitive data. Published huddle content is readable by anyone with the
  deployment URL, so keep genuinely confidential numbers out of huddles.

## Notes / roadmap

- Dark mode ships (follows the device, toggle to override).
- Multi-store support (per-store namespacing) is the obvious next step if
  this outgrows one location.
- A native app wrapper is unnecessary to start: the web app is
  phone-friendly and QR-launched. If you later want push notifications or
  home-screen install, a PWA manifest is the cheapest path.
