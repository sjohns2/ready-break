# Next Steps

Status as of late August 2026: the 2026 World Cup is over (Final kicked off
July 19), the contest has run its course, and the codebase is healthy —
`bun run typecheck` is clean and the full suite (`bun run test`, 21 files /
149 tests) passes. Everything below is either wrap-up work or investment for
a future edition, roughly in priority order.

## 1. Post-tournament wrap-up

- **Freeze and archive final standings.** The leaderboard is computed live
  from the database; the contest's outcome only exists as long as the Convex
  deployment does. Export the data (`bunx convex export --path backup.zip`,
  see DEPLOY.md) and consider a static "final results" snapshot (page or
  JSON) so the winners are preserved if the deployment is torn down.
- **Verify every result is recorded.** `convex/ops.ts` only bulk-applied the
  R16; QF/SF/BM/F were entered by hand via `/admin`. Confirm all 15 scored
  slots plus BM have recorded winners so the boards and awards are final
  (`bunx convex data results --prod`).
- **Decide the deployment's fate.** Keep it up read-only for bragging rights,
  or export + tear down. If it stays up, joining is already closed
  (join closes at the Final's kickoff) and all matches are lock-expired, so
  no further admin action is needed.

## 2. Restore the missing docs tree

Code comments reference design docs that are not in the repository:
ADRs 0001–0010 (crypto, admin auth, Bronze Match, scoring rework) and
`docs/superpowers/specs/2026-07-04-per-match-locking-design.md`
(cited in `convex/lib/schedule.ts`). They were written in a working
environment that never got committed. Either recover and commit them under
`docs/`, or rewrite the load-bearing ones as short ADRs from the code —
the scoring (ADR 0010) and per-match-locking decisions are the two most
worth capturing. Until then, treat the in-code comments as the source of
truth.

## 3. Make the app reusable for the next tournament

The 2026 edition is hardcoded in three places; a 2030 run (or any other
bracket) means editing source. To parameterize:

- `convex/lib/schedule.ts` — `KICKOFFS` (real kickoff timestamps) and
  `JOIN_CLOSES_AT`. Could move into the `settings` table or a seeded
  `schedule` table, admin-editable.
- `convex/ops.ts` — `R16_RESULTS` is a one-shot with 2026 results baked in.
  Generalize into `applyRoundResults` taking the round's results as args.
- `convex/access.ts` — `R16_DEFAULT_LOCK_AT` (legacy; see cleanup below).
- Team names are free strings matched exactly by scoring; a `teams` table
  with canonical names (and flag assets) would remove the
  spelling-sensitivity that `ops.ts` already has to defend against.

## 4. Schema and dead-code cleanup

- `settings.r32LockAt` / `settings.r16LockAt` are intentionally ignored by
  the per-match lock rule (`matchIsLocked`) but still live in the schema and
  are still settable via `admin.setLock`'s `"auto"` mode — an admin could set
  a timestamp that does nothing. Drop the fields, the `"auto"` arm, and the
  related UI, or wire them back in as overrides.
- `access.migrate` and `convex/lib/migrate.ts` handled the one-time
  pre-PIN → PIN migration; once no legacy deployment matters, retire them.
- `picks.getR32AndR16Teams` is misnamed (it now returns matchups for every
  slot — the comment says so). Rename to `getSeededTeams` next time the API
  is touched.

## 5. Product polish (explicitly deferred during the tournament)

- **Dark mode.** Light mode only today; `next-themes` is already a
  dependency and the reveal page was designed against a dark-mode handoff.
- **Real flag assets.** Team "flags" are gradient chips with 3-letter codes
  (`chipGradient` in `components/PickCard.tsx`).
- **QR image download.** `/qr` renders live; a downloadable/printable image
  was noted as future polish in DEPLOY.md.

## 6. Hardening (only if the pool outgrows "trusted friends")

Accepted trade-offs at current scale, worth revisiting before any wider use:

- `leaderboard.leaderboards` and the admin contestant queries do full table
  scans per invocation — fine for dozens of players, not thousands.
- Player identity is name + 4-digit PIN with no rate limiting on
  `access:recover` PIN attempts; a real deployment at scale would want
  attempt throttling and per-user auth.
- The access code is readable by any client via `access.getSettings` (that's
  what powers `/qr`) — by design, but it means the code is not a secret from
  anyone who can reach the deployment URL.

## Non-goals

- R32 auto-advancing into R16 — deliberate (admin seeds R16 from real
  winners).
- Points for R32 — deliberate tutorial round.
- Heavyweight auth — the shared-code + PIN model is a feature for this
  audience, not a gap, at current scale.
