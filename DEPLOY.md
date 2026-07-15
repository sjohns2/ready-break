# Deploying Ready? Break! (Vercel + Convex)

The app is a Next.js frontend (built with **bun**) backed by a Convex
deployment. Vercel builds and serves only the frontend; Convex hosts the
schema + functions and the data.

## Environment variables

The frontend needs the public Convex URL at build time. Set these in your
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

> ⚠️ **Migrating from the bracket app**: this codebase replaced the World Cup
> bracket game and the Convex schema is not compatible with bracket-era data
> (contestants/picks/results tables are gone). Deploy to a **fresh Convex
> deployment**, or export anything you want to keep
> (`bunx convex export --path backup.zip`) and clear the old tables first.

## First-run setup (production)

Seed manager accounts (note `--prod`). Pass real credentials at run time;
never commit them:

```
bunx convex run admin:setupAdmins --prod \
  '{"admins":[{"username":"<manager>","displayName":"<Name>","password":"<password>"}]}'
```

Then from `/admin`: add the employee roster (paste "ID, First, Last" lines),
create the first huddle, publish it, and put `/display` on the TV.

## Data operations

- Copy dev → prod:
  `bunx convex export --path backup.zip`, then
  `bunx convex import --prod --replace-all backup.zip`.
  Imports preserve `_id`s, so employee/manager localStorage sessions survive.
- Ad-hoc inspection: `bunx convex data <table> --prod`.

## Rollback

Point the frontend back at a previous deployment by updating the
`NEXT_PUBLIC_CONVEX_URL` / `NEXT_PUBLIC_CONVEX_SITE_URL` environment variables
and redeploying.

## Notes

- Security is intentionally light (employee ID + PIN, bearer sessions) —
  right-sized for a single store's break-room app. Published huddles are
  readable by anyone with the deployment URL; keep genuinely confidential
  figures out of huddle content.
- Managers: rotate passwords via the dashboard (`admin.resetAdminPassword`);
  employee PIN resets are built into the Roster tab.
