# Ready? Break!

A daily team-huddle app for retail stores — the morning meeting, on every
employee's phone, with a live display for the break-room TV.
Next.js (App Router) + Convex + Tailwind v4.

The visual system is **The Board** (designed in the Claude Design project
"App design for morale boosting"): chunky game-piece UI — paper cards with
ink borders and hard offset shadows, Baloo 2 type, letter-tile icons,
tile-dot progress — on a painted scene. Three user-selectable themes:
**Aurora** (default), **Starry Night**, and **Sunny Beach**.

Employees scan a QR code, sign in with their **employee ID + a PIN they
choose**, and see everything from the huddle: the icebreaker (they answer
from their phone and it streams onto the TV), shout-outs, yesterday's
numbers and today's goals, announcements, the training exercise, and their
zone + break time. Anyone who missed the huddle catches up from the archive.

## The huddle, section by section

| Section | What it holds | Interactive? |
|---|---|---|
| 🧊 The question | The day's icebreaker | Employees answer from their phones; answers stream onto the TV live |
| 👏 Humans being great | Peer shout-outs with claps | Employees submit; a **manager approves** before it hits the Board |
| 🧠 Huddle trivia | Our own format — stacked A/B/C/D on the phone, suspense tally + REVEAL on the big screen, streaks | Fully live: manager drives, phones lock in |
| 📈 The numbers | Yesterday's KPIs, today's goals, recap notes | — |
| 📣 Stuff worth knowing | Store ops (parking), careers (internships), promos — letter-tile rows with detail modals | — |
| 🎓 Training time | Video / slides / PDF / Kahoot link or activity, plus small-group splits | — |
| 🗺️ Zones & breaks | The zone chart; the employee's own row is flagged on their phone | — |

## Routes

```
/          employee sign-in (first-time claim: employee ID + choose a PIN)
/today     The Board — today's huddle feed (interactive) + recent archive
/huddle/x  read-only past huddle
/trivia    live trivia, phone view
/display   break-room big screen — live sections; trivia takes it over
/qr        "scan to sign in" QR page
/admin     manager panel: Today, Board, Approvals, Trivia, Roster, QR & screen
```

## Files

```
convex/
  schema.ts          employees, huddles, icebreakerAnswers, shoutouts,
                     triviaSessions/Answers, admins, adminActivity
  lib/huddle.ts      section ids/labels + section payload validators (shared with frontend)
  access.ts          employee auth: claim / signIn / changePin / requestPinReset
  admin.ts           manager auth + roster + employee PIN resets + activity feed
  huddles.ts         huddle CRUD, publish, live-section control, icebreaker answers
  shoutouts.ts       approval queue, claps, manager posts
  trivia.ts          launch / answer / reveal / next, streaks, summary
app/
  page.tsx           employee sign-in
  today/page.tsx     The Board feed
  trivia/page.tsx    trivia phone view
  huddle/[id]/       archive detail
  display/page.tsx   big-screen view
  admin/page.tsx     manager panel (+ HuddleEditor, Roster, Approvals, TriviaControl)
components/
  board/             The Board design system (core, pieces, game, scene)
  HuddleBoard.tsx    huddle sections as Board pieces (feed + archive)
  QRCode.tsx         sign-in QR piece
lib/icebreakers.ts   the 🎲 SURPRISE ME question bank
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

- Theming: three Board scenes (Aurora / Starry Night / Sunny Beach), picked
  from the feed and persisted per device. Tokens live in `app/globals.css`;
  components never hardcode theme colors.
- Designed but not yet built (wireframed in the design project, awaiting a
  hi-fi pass there): bracket picks (`MatchupCard` is ported and ready), a
  richer announcement composer, and dedicated break-room signage.
- Multi-store support (per-store namespacing) is the obvious next step if
  this outgrows one location.
- A native app wrapper is unnecessary to start: the web app is
  phone-friendly and QR-launched. If you later want push notifications or
  home-screen install, a PWA manifest is the cheapest path.
