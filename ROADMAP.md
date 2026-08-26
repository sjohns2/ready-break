# Roadmap / working notes

Handoff state for the next working session. Read alongside README.md.
Branch: `claude/ready-break-dev-cycle-ora30u` (all work lives here; no PR
opened yet — repo owner decides when to merge to `main`).

## Where things stand (2026-07)

Completed, in commit order:

1. **Bug-hunt + hardening** of the original World Cup bracket app (six
   confirmed bugs fixed with regression tests) and dark mode.
2. **Reshape into the huddle app** — employees/huddles/icebreaker domain,
   sign-in via employee ID + PIN claim, TV display, manager panel.
3. **The Board design system** implemented from the Claude Design project
   *"App design for morale boosting"* (three scene themes, all 17
   components), plus the two fully-designed modules: manager-approved
   shout-outs with claps, and live huddle trivia (phone + big screen).
4. **Accessibility + responsive pass** — keyboard access for every
   interactive piece, focus rings, dialog semantics, headings, reduced
   motion, touch targets, busy guards, and a phone-usable manager panel
   with URL-synced tabs.

Verification baseline: `bun run typecheck`, `bun run test` (45 tests),
`bun run build` all green. Note: this dev sandbox cannot reach Convex, so
backend behavior is verified via convex-test and UI via Playwright against
a placeholder deployment (data-driven views show empty states).

## Next up: user-story-driven UX round

The repo owner is writing user stories (personas × scenarios: manager
prepping, manager running the huddle from a phone, engaged employee,
skeptical employee, new hire day one, missed-the-huddle, odd days like
truck day / skeleton crew). Process when they arrive: walk each story
against the app → classify *flows / stumbles / breaks* → prioritized fixes
with before/after screenshots.

## Deferred UX items (from the design review — likely demanded by stories)

- **Trivia finale**: `trivia.summary` (ranked correct counts + best
  streaks) exists in the backend but is never shown. Add a 🏆 FINAL
  SCORES big-screen slide and a phone bragging-rights card when a session
  ends.
- **Destructive-action guards**: Approvals DISMISS / board-remove and
  trivia END are one-tap destructive. Add an on-brand BoardModal confirm
  (and replace the `window.confirm` on huddle delete with the same).
- **🎲 SURPRISE ME**: shuffle the icebreaker bank instead of walking from
  index 0, and offer an undo after swapping.
- **Trivia slab placement**: pin the feature slab directly under the feed
  header while a game is live (currently below shout-outs).
- **Theme switcher placement**: consider moving from feed row 2 down to
  the footer by "sign out" (used once, then noise).
- **HuddleEditor dirty state**: per-section SAVE has no dirty indicator
  and no warning when closing with unsaved edits.
- Design project marks as *wireframed, awaiting hi-fi pass* (do not invent
  UI for these): bracket picks (MatchupCard is ported and ready), richer
  announcement composer, break-room signage.

## Gotchas for a fresh session

- `convex/_generated/api.d.ts` is maintained by hand here (no Convex
  deployment in the sandbox): adding/removing a convex module means
  editing its import list + `fullApi` map to match.
- Build needs `NEXT_PUBLIC_CONVEX_URL` set (any placeholder works for
  builds/screenshots).
- Playwright: use `executablePath: /opt/pw-browsers/chromium`; install
  `playwright-core` in the scratchpad, not the repo.
- Deploying for real needs a **fresh Convex deployment** (schema is
  incompatible with bracket-era data) — see DEPLOY.md.
