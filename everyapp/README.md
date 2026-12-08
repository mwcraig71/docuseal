# STRSeal in EveryApp

App id `strseal`, shown in the Gateway at `strseal.apps.strinteg.dev`.

STRSeal (this DocuSeal fork) is a Rails app, and EveryApp only runs Cloudflare
Workers, so STRSeal keeps running on Render. This folder is a small Worker
that sits behind the Gateway and passes every request through to Render:

- Adds the "‹ All apps" bar at the top of every page (hidden when the Worker
  has no `GATEWAY_URL`).
- Keeps each Gateway member's STRSeal sign-in in D1 (`cookie_jar`), because the
  Gateway never passes browser cookies to an app. Members sign in to STRSeal
  once inside the Gateway.
- Rewrites STRSeal's absolute links and redirects to this app, except signer
  links (`/d/`, `/s/`, `/p/`, `/e/`), which stay on the Render address so people
  outside Strinteg can sign without a Gateway account.
- Forwards only the headers STRSeal needs. The Gateway's `x-everyapp-*`
  identity headers never reach Render.

The Render address is the `STRSEAL_URL` setting (default
`https://docuseal-62pz.onrender.com`); change it with
`pnpm everyapp configure strseal` from the Gateway checkout.

## Deploy

```
cd ~/Projects/docuseal/everyapp
pnpm install
node ~/Projects/everyapp-gateway/packages/cli/bin/everyapp.js deploy
```

## Develop

```
pnpm install
pnpm test
pnpm dev                       # local dev Gateway at http://strseal.localhost:8787
EVERYAPP_BUILD=1 npx cf build  # the same build the deploy runs
```

`cf` is pinned to 1.0.0-beta.14: beta.30 refuses the Cloudflare Vite plugin the SDK uses.

## STRSeal's data (Render settings)

STRSeal's database and files live in the Strinteg Supabase project
(`ueknhdfqxkksyjsbtcfq`), not on Render:

- Postgres: schema `strseal`, owned by role `strseal`, which can use only that
  schema (plus `extensions` for `btree_gin`). Render's `DATABASE_URL` uses the
  session pooler (port 5432), user `strseal.ueknhdfqxkksyjsbtcfq`,
  `?schema_search_path=strseal,extensions`.
- Files: private Storage bucket `strseal-files`, through DocuSeal's S3 settings
  (`S3_ATTACHMENTS_BUCKET`, `S3_ENDPOINT`, `AWS_REGION=us-west-2`,
  `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`).

Passwords and keys are in 1Password (vault `Strinteg_Dev`), never in this repo.
