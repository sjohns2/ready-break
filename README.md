# Ready? Break!

A World Cup 2026 bracket prediction game for a trusted pool (office/friends).
Knockout-stage contest from the Round of 32 onward, with Simple and Advanced
scoring modes, two live leaderboards, and **Champion** / **Golden Boot** awards.

Next.js (App Router) + Convex + Tailwind v4 + shadcn/ui, built with **bun**.
See [DEPLOY.md](DEPLOY.md) for deployment and data operations.

## How the game works

- **Join:** players enter a shared access code (typed, or scanned from `/qr`),
  their first + last name, and a 4-digit PIN. The PIN (PBKDF2-hashed, never
  stored in plaintext) lets them recover their bracket on a new device or after
  a `localStorage` clear. A "Forgot PIN?" flow queues a request that an admin
  resolves by issuing a one-time temp PIN (forced change on next sign-in).
- **R32 = tutorial round:** players can pick Round-of-32 winners, but those
  picks are worth zero points — they exist so everyone learns the UI. The
  `/reveal` page turns finished R32 matches into a scorecard-style reveal.
  R32 picks do **not** auto-fill the R16; the admin seeds R16 manually from
  the real winners.
- **Scored rounds:** R16 → QF → SF → Final (15 scored slots). The bracket also
  tracks the Bronze Match (`BM`), auto-filled with the semifinal losers.
- **Modes:** every pick is either **Simple** (winner only) or **Advanced**
  (winner + finish method + exact score, including a penalty-shootout score).

## Scoring

R32 is always zero. For every other match:

| Award | Points | Applies to |
|---|---|---|
| Winner correct | +3 | both modes |
| Method correct (FT / AET / PK) | +2 | Advanced |
| Exact score correct | +2 | Advanced |
| PK score correct (requires exact score) | +3 | Advanced |

- **Simple board** ranks by winner points; ties broken by closeness of the
  predicted Final score. Top spot(s) earn the **Champion** award.
- **Advanced board** (players with any advanced pick) ranks by total points;
  ties broken by exact-score count, then method-correct count. Top spot(s)
  earn the **Golden Boot**.

Constants live in `convex/lib/bracket.ts` and `convex/lib/scoring.ts`.

## Lock model (per match)

Each scored match locks individually at its **real kickoff time**, hardcoded
in `convex/lib/schedule.ts` (`KICKOFFS`, UTC). On top of that:

- **R32** has no kickoff entries — it's governed solely by the manual
  `r32Locked` switch in `/admin`.
- **`r16Locked`** doubles as an emergency all-lock for every scored match.
- Unknown non-R32 slots fail **closed** (locked).
- Joining closes at the Final's kickoff.

Lock checks run server-side in `convex/picks.ts`: a submission touching a
locked slot is rejected in its entirety unless it resends the stored pick
unchanged; stored picks on locked slots always survive a save.

## Files

```
convex/
  schema.ts          contestants (PIN hash), picks, results, settings,
                     admins, adminActivity
  access.ts          setup / join / recover / PIN change + reset requests /
                     setupAdmins / legacy migrate
  picks.ts           savePicks (per-match lock enforcement) + pick/result queries
  admin.ts           login, seedTeams, setResult (winner cascade + BM loser
                     cascade), clearResult (un-advance), locks, PIN-reset queue,
                     password + access-code rotation, activity feed
  leaderboard.ts     scoring aggregation, two boards, awards
  ops.ts             one-shot bulk result entry from the CLI (internalMutation)
  lib/               bracket tree, kickoff schedule + lock rule, scoring,
                     PBKDF2 crypto, cascade + migration helpers
app/
  page.tsx           redirect: existing session → /dashboard, else /join
  join/              access-code gate, create-or-recover, forced PIN change
  dashboard/         player home: progress, next kickoff, lock schedule,
                     daily recap, award eligibility
  bracket/           pick flow (card stack, Simple/Advanced per pick)
  reveal/            R32 tutorial scorecard reveal (confetti on exact calls)
  leaderboard/       both boards + podium + awards
  qr/                public scan-to-join display (live access code)
  admin/             admin panel: login, seeding, results, locks, PIN resets
components/, lib/    client widgets and helpers (players, reveal state, errors)
tests/               vitest + convex-test suite (bun run test)
```

## Development

```bash
bun install
bunx convex dev            # creates the deployment, generates convex/_generated
# add NEXT_PUBLIC_CONVEX_URL to .env.local (printed by convex dev)
bun run dev                # runs next dev + convex dev together

bun run test               # vitest (convex-test, edge-runtime)
bun run typecheck          # tsc --noEmit
```

First-time initialization (Convex dashboard or CLI):

```
access:setup        { accessCode: "YOUR-CODE" }     # settings + empty result rows (all 32 slots incl. BM)
access:setupAdmins  { admins: [{ username, displayName, password }] }
```

`access:setup` is idempotent; `setupAdmins` runs once (recover with
`admin.resetAdminPassword`). If migrating a pre-PIN deployment, run
`access:migrate` once.

## Admin model

Admins are username + password accounts (hashed like player PINs) with an
audit trail in `adminActivity`. Destructive operations (player PIN resets,
password rotation) re-prompt the caller's password. Recording a result
auto-advances the winner into the next round — and, for semifinals, the loser
into the Bronze Match; `clearResult` undoes one level of that cascade.
`convex/ops.ts` can bulk-apply a round's official results from the CLI,
skipping anything already recorded by hand (see DEPLOY.md).

## Notes

- Identity is intentionally lightweight (shared code + name + PIN) — fine for
  a trusted pool; anyone with the code can join.
- The 2026 tournament data (kickoff times in `convex/lib/schedule.ts`, R16
  results in `convex/ops.ts`) is hardcoded for this edition.
- Light mode only; team "flags" are generated gradient chips, not real flags.
- Post-tournament status and candidate follow-ups live in
  [docs/NEXT-STEPS.md](docs/NEXT-STEPS.md).
