# Deploying Ready? Break! (Vercel + Convex)

The app is a Next.js frontend (built with **bun**) backed by a Convex
deployment. Vercel builds and serves only the frontend; Convex hosts the
schema + functions and the data.

## Environment variables

The frontend needs the public Convex URLs at build time. Set these in your
Vercel project's **Environment Variables** (or a local `.env.local` for
development) — do **not** commit real deployment URLs:

```
NEXT_PUBLIC_CONVEX_URL=https://<your-deployment>.convex.cloud
NEXT_PUBLIC_CONVEX_SITE_URL=https://<your-deployment>.convex.site
```

`bunx convex dev` prints these for your dev deployment; `bunx convex deploy`
targets production.

## Deploying changes

- **Frontend**: `vercel deploy --prod`, or push to `main` if the Vercel
  GitHub integration is connected. Vercel builds with bun (`bun install` /
  `bun run build`, see `vercel.json`) and ships the frontend only.
- **Backend (schema + functions)**: `bunx convex deploy` pushes local Convex
  code to production. Run this **before** the Vercel deploy whenever
  `convex/` changed. No `CONVEX_DEPLOY_KEY` is needed when running locally as
  a logged-in Convex user.

## Data operations

- Copy dev → prod:
  `bunx convex export --path backup.zip`, then
  `bunx convex import --prod --replace-all backup.zip`.
  Imports preserve `_id`s, so player/admin localStorage sessions survive.
- Ad-hoc inspection: `bunx convex data <table> --prod`.

## Bulk result entry

After a round finishes, `convex/ops.ts` carries a one-shot internal mutation
with the official results (e.g. `applyR16Results` — Round of 16, which
auto-fills the quarterfinal matchups). Deploy the backend, then run it:

```
bunx convex deploy
bunx convex run ops:applyR16Results --prod
```

It is safe to run at any time: matches already recorded via `/admin` are
skipped, as is any slot whose seeded team names don't contain the expected
winner (each skip is explained in the returned report). Recorded winners
auto-advance into the next round exactly as manual `/admin` entry would.

## Rollback

Point the frontend back at a previous deployment by updating the
`NEXT_PUBLIC_CONVEX_URL` / `NEXT_PUBLIC_CONVEX_SITE_URL` environment variables
and redeploying.

## Access code + admins

- **Access code**: a shared secret players type (or scan via QR) to join at
  `/join?code=<YOUR_ACCESS_CODE>`. Set it via `access:setup` /
  `access:setAccessCode`; keep it out of source control and rotate it if it
  leaks.
- **Admins** are seeded with `access:setupAdmins` (note `--prod`). Pass real
  usernames/passwords at run time; never commit them:

```
bunx convex run access:setupAdmins --prod \
  '{"admins":[{"username":"<admin>","displayName":"<Name>","password":"<password>"}]}'
```

## Notes

- Security is intentionally light (shared code + name + PIN) — fine for a
  trusted pool; anyone with the code can join, so share the URL accordingly.
- Light and dark themes (follows the device by default; floating toggle to
  override). QR image generation and real flag assets are future polish.
