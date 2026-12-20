# Moving the studio to our own server

Ordered so that every step is reversible and the live site keeps working until
the last one.

## 1. Take a fresh export

```bash
./scripts/export-from-supabase.sh        # env as in ../README.md
git status data/                          # counts and hashes in data/manifest.json
```

Check `data/manifest.json` against the live project: companies, tours, accounts,
objects. If a number looks wrong, stop here.

## 2. Stand the stack up on the server

```bash
git clone <repo> && cd tour-studio/db
cp .env.example .env                      # strong POSTGRES_PASSWORD, AUTHENTICATOR_PASSWORD
node local/keys.mjs .env.keys             # fresh JWT_SECRET for this deployment
PUBLIC_BASE=https://tours.example.com     # in .env
docker compose up -d --build
```

Put a TLS terminator in front of port 8080 (Caddy, nginx, or the host's load
balancer). `PUBLIC_BASE` must be the public https origin.

## 3. Load the data

The compose stack imports whatever is in `data/` on first start. For a later
refresh on a running database:

```bash
TARGET_DSN='postgres://postgres:pw@127.0.0.1:5432/tourstudio' \
STORAGE_PUBLIC_BASE='https://tours.example.com/storage/v1/object/public/tours/' \
  ./scripts/import.sh                     # on a fresh database only
```

Images: copy `data/files/tours` to the volume mounted at `STORAGE_DIR`.

## 4. Prove it before touching the live site

- `curl -X POST https://tours.example.com/rest/v1/rpc/get_public_tour_v2 \
     -H 'content-type: application/json' -d '{"p_id":"<a published tour id>"}'`
  (the public surface is that one function; the brand view and the tours table
  are closed to anonymous callers)
- open `https://tours.example.com/index.html?t=<a published tour id>` and check
  the panorama loads
- sign in with an account that exists in the export
- run `tests/api.mjs` against the new base with that deployment's keys

## 4b. The CSP allowlist, per page

Every page hard-codes the Supabase host in its own meta tag:

```
connect-src 'self' https://aletokqglmxedwxtmbco.supabase.co;
img-src 'self' data: blob: https://aletokqglmxedwxtmbco.supabase.co
```

`index.html`, `login.html`, `dashboard.html`, `admin.html` and `activate.html`
each carry their own copy. If the pages and the API are on the same origin,
`'self'` covers it and nothing needs editing. If they are on different hosts,
every one of those tags must name the API origin, or the browser blocks the
request and nothing appears in any server log — a move that looks finished and
silently is not.

`local/gateway.mjs` does this for a local run: it serves the pages with the
host swapped to `PUBLIC_BASE`, from the same value that fills `config.js`. The
files in the repository keep the production allowlist.

## 4c. https, not http

`store-hardened.js` refuses to sign or load an image whose URL is not `https:`
or not on the configured API origin. A stack served over plain http therefore
shows a tour whose panorama never appears. The local runner serves TLS with a
throwaway certificate (`local/.dev-cert.pem`, made by `tests/run-tests.sh`, and
`--ignore-certificate-errors` in the test browser). On a server the TLS
terminator in front of the gateway does the same job for real.

## 4d. The asset origin inside the database

`ows_private.tour_asset_url()` used to hard-code the Supabase storage URL; the
storage signing rules compare image paths against it. In this copy it reads the
`app.storage_public_base` setting, which `scripts/import.sh` sets per
environment, and `import.sh` rewrites the asset URLs already stored inside
`tours.data` and `companies.logo_url`. Set it to the new host's
`/storage/v1/object/public/tours/` before importing, or the signing rules will
not recognise the company's own images.

## 4e. Check it in a real browser

Not with curl. Open a published tour, start the walkthrough, switch a room from
the map, and keep the console open: a CSP violation is the failure mode that
looks like success everywhere else. `tests/e2e.mjs` does exactly this — it fails
on any Content Security Policy message, on a panorama that does not render, and
on a room switch that does not move.

## 5. Point the app at it

The app reads `window.TS_CONFIG` from `assets/config.js`. Two ways:

- **keep the gateway**: point the site's host at the gateway and it serves the
  config for you (nothing in the repo changes);
- **static hosting** (GitHub Pages, Netlify): set `supabaseUrl` to the gateway's
  public origin and `anonKey` to `ANON_KEY`. That is the only edit.

## 6. Google sign-in

In Google Cloud, add `https://tours.example.com/auth/v1/callback` as an
authorised redirect URI and set it in GoTrue's `GOTRUE_EXTERNAL_GOOGLE_*`. Email
and password sign-in needs nothing.

## 7. Keep both sides in step

Until the old site is retired, export from Supabase on a schedule and keep the
new database as the destination. `scripts/export-from-supabase.sh` is
idempotent; `import.sh` expects an empty database, so for a refresh load into a
new database and switch the container's `POSTGRES_DB`.

## Rollback

Nothing in steps 1–4 touches the live project. If the new stack misbehaves, the
live site is still on Supabase; leave the containers stopped and nothing has
changed for customers.
