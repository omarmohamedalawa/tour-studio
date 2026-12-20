# Handoff: OWS Tour on our own Postgres

Written 20 Dec 2026 for whoever picks this up next. Everything here is either
in this folder or one command away; nothing in production was changed to build
it.

## Where it stands

- `db/` in `tour-studio` (public repo): schema, export/import, a local stack,
  and three test suites. Committed and pushed.
- The live site still runs on Supabase, untouched. The only thing that has
  happened to the live project is reads: dumps, and the read-only isolation
  probes.
- The last full run against the current live schema and the current frontend:
  **27/27 API flows, 28/28 isolation checks, 11/11 browser checks.**

## Setup checklist, from nothing

1. **Get the code.** `git clone https://github.com/omarmohamedalawa/tour-studio`
   and work in `db/`.
2. **Keys.** `node local/keys.mjs .env.keys` writes `JWT_SECRET`, `ANON_KEY`,
   `SERVICE_KEY`. Copy them into `.env` next to `POSTGRES_PASSWORD` and
   `AUTHENTICATOR_PASSWORD`. Never commit `.env` or `.env.keys`.
3. **A database.** Either `docker compose up --build` (Postgres 17 + GoTrue
   v2.200 + PostgREST 16.8 + the gateway), or `./local/run-local.sh` with
   `PG_BIN`, `GOTRUE_BIN`, `POSTGREST_BIN` pointing at local binaries.
4. **Data.** `scripts/export-from-supabase.sh` needs `SUPABASE_DB_URL`,
   `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `PG_DUMP` (17). It writes
   `data/*.sql`, `data/files/`, and `data/manifest.json`.
   `scripts/import.sh` loads that into an empty database and sets the asset
   origin. On a fresh clone with no export, `import.sh` builds the schema only.
5. **Tests.** `PGPORT=… GOTRUE_BIN=… POSTGREST_BIN=… CHROME=/usr/bin/google-chrome
   ./tests/run-tests.sh` builds a throwaway database, brings the stack up on
   spare ports over TLS with a throwaway certificate, and runs all three suites.

## What the local stack is, exactly

| piece | what runs | verified |
| --- | --- | --- |
| database | Postgres 17, schema dumped from live | 5 companies, 4 tours, 6 accounts, 7 identities, 26 object rows, 16 public functions, 10 ows_private functions |
| auth | GoTrue v2.200 (same service Supabase runs), the live `auth` schema and rows | signup, password sign-in, refresh, JWT role `authenticated` |
| API | PostgREST 16.8 on the same tables, policies and grants | every flow in `tests/api.mjs` |
| storage | `storage.objects` rows + bytes on disk, rules from the same SQL functions | upload, sign, byte-identical read, refusal outside a published tour |
| public viewer | `/functions/v1/tour-asset` served by the gateway, resolved by `public.resolve_published_tour_asset` | a real browser: images load, rooms switch, no CSP violations |
| pages | the studio itself, with its CSP host rewritten to this deployment | signup, company setup, editor upload, viewer |

Not verified here: the docker images themselves (no docker in this sandbox —
the same binaries were run as processes instead), a real server, Google
sign-in, and any backup of this database.

## What remains for the server move

1. **TLS in front of the gateway.** Required, not optional: the frontend refuses
   to load images that are not `https:`.
2. **CSP per environment.** Every page names the API host in its own meta tag;
   the gateway rewrites it locally, and on a server the pages must be served
   with the new host in that tag (`docs/MIGRATION.md` 4b).
3. **Asset origin in the database.** `app.storage_public_base` is set by
   `import.sh` per environment and `ows_private.tour_asset_url()` reads it; the
   import also rewrites the URLs already stored inside `tours.data` and
   `companies.logo_url` (4d).
4. **Image bytes.** `data/files/tours/…` must be copied to the volume mounted at
   `STORAGE_DIR`. The export fetches what the public key is allowed to sign;
   objects belonging to no published tour are listed in
   `data/files/.export-report.txt` and need a service key or the dashboard.
5. **Google sign-in.** A new authorised redirect
   (`<PUBLIC_BASE>/auth/v1/callback`) and the provider secret in GoTrue.
6. **Backups of our own database.** Not built yet. `pg_dump` on a timer with a
   retention rule is the next piece, and the live backup repo
   (`tour-studio-backups`) is the existing precedent.
7. **Refresh before cutover.** Live keeps moving: `export-from-supabase.sh`
   again, import into a fresh database, and re-run the suites. The last export
   was taken 20 Dec 15:24 Cairo and already carries `get_public_tour_v2`,
   `resolve_published_tour_asset`, `get_my_storage_usage`,
   `serialize_existing_tour_quota` and the `operator_account_audit` trigger.
8. **Cutover.** Point the pages at the new origin (`supabaseUrl` + `anonKey` in
   `assets/config.js`, or let the gateway serve that file), keep the Supabase
   project read-only for a few days, then retire it.

## Known gaps, unchanged

- `admin_overview()` counted image bytes for the old `<tour id>/…` layout; this
  copy fixes it in `migrations/007_fix_admin_overview.sql` and `tests/api.mjs`
  proves it. **Live still runs the old function** — deliberately left to the
  agent that owns live changes.
- The export is generated, never committed and not versioned anywhere: the rows
  carry customer emails, password hashes and their images.
- The studio's shared CSS/header come from the `ows-tour-site` repo, so a local
  run logs 404s for `/ows-tour-site/site.css`. Cosmetic.

## Facts worth not rediscovering

- Supabase project `aletokqglmxedwxtmbco`, Postgres 17.12, session pooler
  `aws-1-eu-west-1.pooler.supabase.com:5432`, user `postgres.<ref>`.
- `pg_dump` must be version 17 against that server; the vault login
  "Tour Studio backup - Supabase database (postgres)" holds the password, and
  the GitHub token in the vault covers `tour-studio` and `ows-tour-site` only
  (it has no access to `tour-studio-backups`).
- Tour ids are exactly 8 lowercase characters; the public viewer document only
  answers for ids of that shape.
- The public surface is `get_public_tour_v2` alone. `company_brand`,
  `get_published_tour`, the `tours` table and `operator_users` are all closed to
  anonymous callers, and the operator RPCs are closed to company accounts.
