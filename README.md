# Ready? Break!

A World Cup bracket prediction game. Round-of-32-and-beyond prediction contest.
Next.js (App Router) + Convex + Tailwind v4 + shadcn/ui.
Kahoot-style join (shared code + name), Simple and Advanced brackets, two live
leaderboards with **Champion** and **Golden Boot** awards.

## R32 = Tutorial Round

The Round of 32 is a **free tutorial**:
- Players can pick R32 winners.
- **Those picks don't count** toward leaderboard points.
- The Round of 16 is the first round that counts.

R32 picks **do not** auto-fill the R16 — the admin seeds R16 manually after the R32 finishes.

## Files
```
convex/
  schema.ts          contestants, picks, results, settings (per-round locks)
  lib/bracket.ts     bracket tree + scoring constants (shared with frontend)
  access.ts          setup / join / getSettings / migrate
  picks.ts           savePicks (round-aware lock check) / getPicks / getR32AndR16Teams
  admin.ts           seedTeams / setResult (no R32 auto-advance) / setLock / updateCodes
  leaderboard.ts     scoring (skips R32) + two leaderboards
app/
  page.tsx           join screen
  bracket/page.tsx   -> components/BracketForm.tsx
  leaderboard/page.tsx
  admin/page.tsx     code-gated admin panel (R32 + R16 + lock controls)
components/
  BracketForm.tsx    player bracket form (R32 tutorial + R16/F real)
  ui/                shadcn/ui components
```

## Setup
```bash
bun install
bunx convex dev            # creates the deployment, generates convex/_generated
# add NEXT_PUBLIC_CONVEX_URL to .env.local (printed by convex dev)
bun run dev
```

Initialize once (Convex dashboard > Functions):
```
access:setup  { accessCode: "WORLDCUP" }
```
This creates empty result rows for all 31 slots (16 R32 + 8 R16 + 4 QF + 2 SF + 1 F) and sets the default R16 auto-lock to **2026-07-04 17:00 UTC (1:00 PM ET)**. It is first-run only — once settings exist it rejects, and the access code rotates through the admin-gated `admin:updateCodes` / `admin:rotateAccessCode`.

If migrating from the old single-`locked` schema:
```
access:migrate  {}
```

## Run of show (timing matters)

| When | What |
|---|---|
| Now → June 28 | Players join via `/` and start filling R32 (tutorial). |
| **June 28** | Admin seeds the 16 R32 matchups (32 teams) via `/admin`. |
| June 28 – July 2 | R32 plays out in real tournament. Players can keep editing their tutorial R32 picks. |
| **Night of July 3** | Admin seeds the 8 R16 matchups via `/admin` (using the actual R32 winners). |
| Morning of July 4 | Players finalize their R16 picks. |
| **July 4, 1:00 PM ET** | R16 picks auto-lock. (Default — admin can adjust in `/admin` lock controls.) |
| July 4 – July 7 | R16 plays out. Admin records each result in `/admin`; winners auto-advance. |
| July 11+ | QF / SF / Final continue as before. |

## Scoring

Advancement points (both modes): R16 = 1, QF = 2, SF = 4, Champion = 8.
- **Simple:** advancement points only. Tiebreaker = closeness of predicted final score.
- **Advanced:** advancement points + 1 (correct FT/PK) + 2 (exact scoreline, incl. PK score).
  Tiebreakers: exact-score count, then method-correct count.

R32 is excluded from scoring by design (`ROUND_POINTS.R32 = 0` and `leaderboard.ts` skips the round).

Tune any of these in `convex/lib/bracket.ts`.

## Lock model

- **R32:** No default auto-lock. Admin can set an auto-lock time or toggle the manual switch.
- **R16:** Auto-locks at the configured timestamp (default July 4, 1:00 PM ET). Admin can adjust or override.

A round is **locked** when either:
1. Its manual switch is on, OR
2. Its auto-lock timestamp is set and the current time has reached it.

Lock checks happen server-side in `convex/picks.ts`. Submissions targeting a locked round are rejected in their entirety (all-or-nothing).

## Notes / things you may want to add

- Identity is name + shared code (no per-user auth). Fine for an office contest.
- `contestantId` is in `localStorage`, so a person edits from the same device.
- 3rd-place match exists in real tournament but isn't tracked here.
- The tournament lock check uses the Convex server's clock (UTC). Document the ET → UTC mapping when adjusting timestamps.
