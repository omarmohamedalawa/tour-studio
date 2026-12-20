#!/usr/bin/env bash
# export-from-supabase.sh — take a fresh, self-contained copy of the live
# project into this folder: schema, policies, grants, rows, account rows,
# storage object rows, and the image bytes.
#
#   export SUPABASE_DB_URL='postgres://postgres.<ref>:<pw>@aws-1-eu-west-1.pooler.supabase.com:5432/postgres'
#   export SUPABASE_URL='https://<ref>.supabase.co'
#   export SUPABASE_ANON_KEY='sb_publishable_...'      # the public key the site ships
#   ./scripts/export-from-supabase.sh
#
# The database password is a secret: pass it in the URL, keep it out of git.
# pg_dump 17 is required against a Postgres 17 project.
set -euo pipefail

cd "$(dirname "$0")/.."
ROOT="$PWD"

: "${SUPABASE_DB_URL:?set SUPABASE_DB_URL}"
: "${SUPABASE_URL:?set SUPABASE_URL}"
: "${SUPABASE_ANON_KEY:?set SUPABASE_ANON_KEY}"
PG_DUMP="${PG_DUMP:-pg_dump}"
PSQL="${PSQL:-psql}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

strip_dump() { # drop pg_dump chrome, keep the statements
  awk 'BEGIN{h=1} /^SET row_security = off;/{h=0; next} h{next} {print}' "$1" \
    | grep -v -E '^\\(un)?restrict' \
    | grep -v -E '^-- PostgreSQL database dump complete' \
    | grep -v -E '^SET default_tablespace' \
    | grep -v -E '^SET default_table_access_method' \
    | grep -v -E '^COMMENT ON SCHEMA public' \
    | grep -v -E '^CREATE SCHEMA public;' \
    | cat -s
}

echo "1/5  ows_private (the access rules the policies and triggers call)"
"$PG_DUMP" "$SUPABASE_DB_URL" --schema=ows_private --schema-only --no-owner --no-privileges -f "$WORK/ows.sql"
{ echo 'SET check_function_bodies = false;'; echo; strip_dump "$WORK/ows.sql"; } > migrations/004_ows_private.sql

echo "1/5  public schema (tables, functions, triggers, policies, grants)"
"$PG_DUMP" "$SUPABASE_DB_URL" --schema=public --schema-only --no-owner -f "$WORK/public.sql"
strip_dump "$WORK/public.sql" | grep -v -E '^ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin' \
  > "$WORK/public_ddl.sql"
{ echo 'SET check_function_bodies = false;'; echo; cat "$WORK/public_ddl.sql"; } > "$WORK/public_full.sql"
# ows_private functions take public table types as parameters, and public
# triggers call ows_private functions: the tables have to exist before either.
awk '/^CREATE TABLE public\./{t=1} t{print} t&&/^\);$/{t=0}' "$WORK/public_full.sql" > migrations/005a_public_tables.sql
awk '/^CREATE TABLE public\./{t=1;next} t&&/^\);$/{t=0;next} !t' "$WORK/public_full.sql" > migrations/005_public_schema.sql
{ echo '-- 006_grants.sql — the privileges the live project gives each role, copied from it'
  echo '-- (pg_dump --schema=public with privileges), plus the storage/ows_private grants.'
  echo
  grep -E '^(GRANT|REVOKE) ' "$WORK/public_ddl.sql" | grep -E 'anon|authenticated|service_role' | sort -u
  echo
  echo '-- Storage: the bucket the studio uploads into.'
  echo 'insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)'
  echo "values ('tours', 'tours', false, 26214400, null)"
  echo 'on conflict (id) do update set file_size_limit = excluded.file_size_limit, public = excluded.public;'
  echo
  echo '-- ows_private is called from policies and triggers; the API roles need to reach it.'
  echo 'grant usage on schema ows_private to anon, authenticated, service_role;'
  echo 'grant execute on all functions in schema ows_private to anon, authenticated, service_role;'
  echo 'grant select on all tables in schema ows_private to service_role;'
} > migrations/006_grants.sql

echo "2/5  auth schema (accounts live here; the app's foreign keys point at it)"
"$PG_DUMP" "$SUPABASE_DB_URL" --schema=auth --schema-only --no-owner --no-privileges -f "$WORK/auth.sql"
{ echo 'SET check_function_bodies = false;'; echo; strip_dump "$WORK/auth.sql"; } > migrations/002_auth_schema.sql

echo "3/5  rows"
"$PG_DUMP" "$SUPABASE_DB_URL" --data-only --inserts --no-owner --no-privileges \
  -t auth.users -t auth.identities -t auth.schema_migrations -f "$WORK/auth_data.sql"
{ echo '-- accounts: auth.users, auth.identities, auth.schema_migrations (the GoTrue version marker).'; echo; strip_dump "$WORK/auth_data.sql"; } > data/20_auth_data.sql

"$PG_DUMP" "$SUPABASE_DB_URL" --data-only --inserts --no-owner --no-privileges --schema=public -f "$WORK/public_data.sql"
{ echo '-- application rows from public'; echo; strip_dump "$WORK/public_data.sql"; } > data/21_public_data.sql

"$PSQL" "$SUPABASE_DB_URL" -Atq > "$WORK/objects.sql" <<'SQL'
select format('INSERT INTO storage.objects (id,bucket_id,name,owner,metadata,created_at,updated_at,last_accessed_at) VALUES (%L,%L,%L,%L,%L::jsonb,%L,%L,%L) ON CONFLICT (bucket_id,name) DO NOTHING;',
  id, bucket_id, name, owner, metadata::text, created_at, updated_at, last_accessed_at)
from storage.objects order by name;
SQL
{ echo '-- 22_storage_objects.sql — object rows (metadata only, no bytes) from the live bucket.'
  echo '-- The image files themselves are fetched by scripts/export-from-supabase.sh into data/files/.'
  echo; cat "$WORK/objects.sql"; } > data/22_storage_objects.sql

echo "4/5  image bytes"
mkdir -p data/files
downloaded=0; skipped=0; denied=0; failed=0
: > data/files/.export-report.txt
while IFS=$'\t' read -r bucket name; do
  dest="data/files/$bucket/$name"
  mkdir -p "$(dirname "$dest")"
  if [ -s "$dest" ]; then skipped=$((skipped+1)); continue; fi
  enc_path=$(python3 -c 'import sys,urllib.parse;print("/".join(urllib.parse.quote(p) for p in sys.argv[1].split("/")))' "$name")
  signed=$(curl -s -X POST "$SUPABASE_URL/storage/v1/object/sign/$bucket/$enc_path" \
    -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer $SUPABASE_ANON_KEY" \
    -H 'content-type: application/json' -d '{"expiresIn":600}' \
    | python3 -c 'import json,sys;print(json.load(sys.stdin).get("signedURL",""))')
  if [ -z "$signed" ]; then
    echo "denied\t$bucket/$name\tthe public key may only sign images a published tour uses" >> data/files/.export-report.txt
    denied=$((denied+1)); continue
  fi
  if curl -sf --max-time 60 "$SUPABASE_URL/storage/v1$signed" -o "$dest"; then
    downloaded=$((downloaded+1))
  else
    echo "failed\t$bucket/$name\tdownload error" >> data/files/.export-report.txt
    failed=$((failed+1))
  fi
done < <("$PSQL" "$SUPABASE_DB_URL" -Atq -F $'\t' -c "select bucket_id, name from storage.objects order by name;")

echo "5/5  manifest"
counts=$("$PSQL" "$SUPABASE_DB_URL" -Atq -F $'\t' -c "
  select 'public.companies', count(*) from public.companies
  union all select 'public.tours', count(*) from public.tours
  union all select 'public.admins', count(*) from public.admins
  union all select 'public.operator_users', count(*) from public.operator_users
  union all select 'auth.users', count(*) from auth.users
  union all select 'auth.identities', count(*) from auth.identities
  union all select 'storage.objects', count(*) from storage.objects;")
python3 - "$counts" "$downloaded" "$failed" "$denied" "$skipped" <<'PY' > data/manifest.json
import hashlib, json, os, sys, datetime
counts, downloaded, failed, denied, skipped = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
tables = {}
for line in counts.strip().splitlines():
    name, n = line.split('\t')
    tables[name] = int(n)
files = {}
total = 0
for base, _, names in os.walk('data/files'):
    for n in names:
        if n.startswith('.'):
            continue
        p = os.path.join(base, n)
        rel = os.path.relpath(p, 'data/files')
        size = os.path.getsize(p)
        total += size
        files[rel] = {'bytes': size, 'sha256': hashlib.sha256(open(p, 'rb').read()).hexdigest()}
sha = {}
for p in ['data/20_auth_data.sql', 'data/21_public_data.sql', 'data/22_storage_objects.sql',
          'migrations/002_auth_schema.sql', 'migrations/004_ows_private.sql',
          'migrations/005a_public_tables.sql', 'migrations/005_public_schema.sql', 'migrations/006_grants.sql']:
    sha[p] = hashlib.sha256(open(p, 'rb').read()).hexdigest()
print(json.dumps({
    'exported_at': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='seconds'),
    'source': os.environ.get('SUPABASE_URL', ''),
    'postgres_version': os.popen(os.environ.get('PSQL', 'psql') + " '" + os.environ['SUPABASE_DB_URL'] + "' -Atqc 'show server_version'").read().strip(),
    'tables': tables,
    'files': {'count': len(files), 'bytes': total, 'sha256': files},
    'sql_sha256': sha,
    'downloads': {'downloaded': downloaded, 'already_present': skipped, 'denied_by_policy': denied, 'failed': failed,
                  'denied_detail': [l.strip() for l in open('data/files/.export-report.txt').read().splitlines()] if os.path.exists('data/files/.export-report.txt') else []},
}, indent=2))
PY

echo "done: $downloaded downloaded, $skipped already present, $denied denied by policy, $failed failed"
python3 -c 'import json;d=json.load(open("data/manifest.json"));print(json.dumps({k:d[k] for k in ("exported_at","tables")},indent=1));print("files",d["files"]["count"],d["files"]["bytes"])'
