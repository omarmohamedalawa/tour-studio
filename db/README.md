# OWS Tour on our own Postgres

The studio's data, out of Supabase's hands and into a database we run. Same
schema, same policies, same functions, same rows, and a stack that runs on one
machine with `docker compose up`. The live site keeps talking to Supabase until
we say otherwise: nothing here touches it.

```
migrations/   001 roles · 002 auth schema · 003 storage · 004 ows_private · 005a public tables ·
              005 public functions/triggers/policies · 006 grants · 007 console byte fix ·
              008 asset origin · 009 operator management
data/         the exported rows (not committed — see data/README.md)
scripts/      export-from-supabase.sh · import.sh
local/        gateway.mjs · storage.mjs · run-local.sh · keys.mjs
tests/        api.mjs (flows over the API) · isolation.mjs (cross-tenant) · e2e.mjs (browser)
HANDOFF.md    the state of this work, the setup checklist and what the move still needs
docker/       the postgres init hook
docker-compose.yml
```

## Run it

With docker:

```bash
cp .env.example .env                 # set POSTGRES_PASSWORD, AUTHENTICATOR_PASSWORD
node local/keys.mjs .env.keys        # prints JWT_SECRET, ANON_KEY, SERVICE_KEY — copy into .env
docker compose up --build            # studio on http://localhost:8080
```

Without docker (any machine with the binaries):

```bash
PG_BIN=/usr/lib/postgresql/17/bin GOTRUE_BIN=gotrue POSTGREST_BIN=postgrest \
  ./local/run-local.sh                # first run creates .pgdata and imports
```

Either way the studio is served by the gateway, which also answers `/rest/v1`,
`/auth/v1` and `/storage/v1`. The app's own `assets/config.js` still points at
Supabase; the gateway serves a local one in its place, so the repository never
carries two configurations.

## Take a fresh copy of the live data

```bash
export SUPABASE_DB_URL='postgres://postgres.<ref>:<password>@aws-1-eu-west-1.pooler.supabase.com:5432/postgres?sslmode=require'
export SUPABASE_URL='https://<ref>.supabase.co'
export SUPABASE_ANON_KEY='<the publishable key the site ships>'
export PG_DUMP=/usr/lib/postgresql/17/bin/pg_dump
./scripts/export-from-supabase.sh
```

It rewrites `migrations/` and `data/` from the live project and writes
`data/manifest.json` (row counts, file count, bytes, a sha256 per file). Images
the public key is not allowed to sign are listed in `data/files/.export-report.txt`
rather than silently dropped.

## Build a database from that copy

```bash
TARGET_DSN='postgres://postgres:pw@server:5432/tourstudio' \
STORAGE_PUBLIC_BASE='https://tours.example.com/storage/v1/object/public/tours/' \
  ./scripts/import.sh
```

`import.sh` also rewrites the asset URLs inside `tours.data` and
`companies.logo_url` from the Supabase host to `STORAGE_PUBLIC_BASE`
(`REWRITE_ASSETS=0` keeps them as they are), and sets the database setting that
`ows_private.tour_asset_url()` reads (migration 008).

## Test it

```bash
# flows: signup, company, tour, plan limits, publish, public read through
# get_public_tour_v2, image upload/sign/read, operator console, refresh, delete;
# then the cross-tenant isolation checks; then the browser suite when CHROME is set
PGPORT=54329 GOTRUE_BIN=gotrue POSTGREST_BIN=postgrest ./tests/run-tests.sh

# the studio in headless Chrome against the running stack
BASE=http://localhost:8080 CHROME=/usr/bin/google-chrome node tests/e2e.mjs
```

## What is ours and what is still Supabase's

| piece | here | on Supabase |
| --- | --- | --- |
| tables, policies, functions, triggers | ours, copied row for row | same |
| accounts | GoTrue v2.200 (the same service Supabase runs), same `auth` schema and rows | same |
| images | `storage.objects` rows plus bytes on disk, rules enforced by the same database functions | storage API + S3 |
| API | PostgREST 16.8 | PostgREST |
| Google sign-in | needs its own OAuth redirect (`<PUBLIC_BASE>/auth/v1/callback`) before it works on a new host | configured |

## The dump is generated, never committed

The export is a snapshot, not source. It lives only on the machine that runs
`scripts/export-from-supabase.sh`, it is never committed to this repository and
it is not versioned anywhere else: one command regenerates it from the live
project whenever it is needed. That keeps customer emails, password hashes and
their images out of a public repository, and keeps the repository from claiming
to hold data that has already moved on.

## Known gaps, stated rather than hidden

- 15 of the 26 objects in the live bucket cannot be downloaded with the public
  key: they belong to no published tour (old files, probe files). They are in
  the manifest as denied. A service-role key or the dashboard gets them.
- `admin_overview()` counts image bytes for objects named `<tour id>/...`; the
  studio now uploads to `<company id>/tours/<tour id>/...`, so the operator
  console reports 0 bytes for new uploads. Copied faithfully from live, not
  silently changed.
- The studio's shared CSS/header come from the `ows-tour-site` repository, so a
  local run logs 404s for `/ows-tour-site/site.css`. Cosmetic; clone that repo
  next to this one if the styling matters.
- No backups of this database yet. `pg_dump` on a schedule is the next piece.
- The exported data (emails, password hashes, images) is deliberately not in
  git: `tour-studio` is a public repository.

## Operator access

`public.operator_users` holds one row per account that may open the operator
console, and `public.is_admin()` is the only thing the admin functions ask.
Since `009_operator_management.sql` the console grants and revokes that itself:
`admin_operators()` lists them with the account's email, `admin_find_account(p_email)`
looks an account up before anything is granted, `admin_add_operator(p_user_id)`
grants and `admin_remove_operator(p_user_id)` takes it back. All four are
SECURITY DEFINER, re-check `is_admin()` on the caller's own token and raise
NOT_ADMIN otherwise; `operator_users` itself stays closed to anon and
authenticated. The last operator cannot be removed, and an operator can only
remove themselves while another one remains.

## A note on `lockdown.sql`

`lockdown.sql` next to this README is the one-off hardening script that was run
against the live project earlier. It is kept for the record; the migrations here
already carry its result (the same functions, policies and column grants), so
nothing needs to run it again.
