# State of play & next steps

_Last updated after the accessibility/responsive pass (commit `fc31c3e`)._
This file is the handoff between working sessions — what's done, what's
deliberately deferred, and what happens next.

## Where things stand

- **Product**: Ready? Break! is a daily team-huddle app for one retail
  store (see README for the full tour). Employee feed, manager panel,
  break-room TV display, live trivia, and manager-approved shout-outs are
  built end-to-end on Convex.
- **Design**: "The Board" design system is fully implemented from the
  Claude Design project _App design for morale boosting_
  (`claude.ai/design/p/af492dd3-dc03-464c-9970-0ddcb43a1983`). Three
  themes, all 17 components ported to `components/board/`.
- **Quality**: typecheck clean, 45 convex-tests passing, production build
  green. Accessibility pass done (keyboard access, focus rings, headings,
  dialog semantics, reduced motion) and the manager panel is responsive
  down to 390px with URL-synced tabs.
- **Not yet deployed**: no live Convex deployment has been pointed at this
  code. DEPLOY.md covers first-run setup; it needs a fresh Convex project
  (schema is incompatible with the old bracket app's data).

## Next up: user-story-driven UX round

The store owner is writing **user stories** — real scenarios per persona
(manager prepping, manager running the huddle, engaged employee, skeptic,
new hire, late arrival, huddle-misser) including odd days (truck day,
skeleton crew, TV down, assistant manager covering). The plan:

1. Walk each story against the app step by step.
2. Classify: flows / stumbles (friction) / breaks (missing capability).
3. Fix in priority order, showing before/after screenshots per story.

## Deferred UX backlog (from the design review)

Known items intentionally left for the story round — expect the stories
to demand most of these anyway:

- **Trivia finale**: `trivia.summary` (ranked correct counts + best
  streaks) is computed by the backend but never shown. Add a 🏆 FINAL
  SCORES slide on `/display` and a bragging-rights card on the phone
  when a session ends.
- **Destructive-action guards**: shout-out DISMISS and trivia END fire
  with one tap; add an on-brand BoardModal confirm (and replace the
  `window.confirm` used for huddle delete with the same).
- **🎲 SURPRISE ME**: shuffles deterministically from index 0 each page
  load — randomize, and offer undo after a swap.
- **Live trivia slab placement**: when a game is live, pin the feature
  slab to the top of the feed (it currently sits below shout-outs).
- **Theme switcher placement**: consider moving from feed row 2 down to
  the footer by "sign out" (used ~once ever).
- **Unsaved-edit safety in HuddleEditor**: dirty indicators on SAVE
  buttons; warn before closing an editor with unsaved rows.

## Design project ↔ code sync

Wireframed in the design project but **awaiting a hi-fi pass there**
(deliberately not built — don't invent UIs for these):

- Bracket picks (4c) — `MatchupCard` is already ported and ready.
- Announcement composer (4e) — a basic composer exists in HuddleEditor.
- Break-room signage (4f) — `/display` covers the need with Board styling.

When the hi-fi designs land in the Claude Design project, re-read it via
the design MCP and implement the same way the rest was done.

## Session workflow notes

- Branch: `claude/ready-break-dev-cycle-ora30u` (all work pushed; no PR
  opened yet — owner hasn't asked for one).
- This sandbox can't reach Convex (network policy), so backend behavior
  is verified through `bun run test` (convex-test) and UI through
  Playwright against `bun run build && bun run start` with a placeholder
  `NEXT_PUBLIC_CONVEX_URL`.
- `convex/_generated/api.d.ts` is maintained **by hand** here (codegen
  needs a deployment): adding/removing a convex module means updating its
  import list and `fullApi` map to match.
- Playwright in this sandbox: launch with
  `executablePath: "/opt/pw-browsers/chromium"`, and install
  `playwright-core` in the scratchpad directory, not the repo.
