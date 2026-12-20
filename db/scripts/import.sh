#!/usr/bin/env bash
# import.sh — build a database from this folder: roles, schemas, functions,
# policies, grants, then the exported rows.
#
#   TARGET_DSN=postgres://postgres:pw@host:5432/postgres ./scripts/import.sh
#
# Meant for an empty database. For a re-run, use a fresh one.
set -euo pipefail

cd "$(dirname "$0")/.."

: "${TARGET_DSN:?set TARGET_DSN, e.g. postgres://postgres:pw@127.0.0.1:5432/postgres}"
PSQL="${PSQL:-psql}"
AUTHENTICATOR_PASSWORD="${AUTHENTICATOR_PASSWORD:-local-dev-authenticator}"
STORAGE_PUBLIC_BASE="${STORAGE_PUBLIC_BASE:-http://localhost:8080/storage/v1/object/public/tours/}"
# Where the asset URLs inside the rows point today. Set REWRITE_ASSETS=0 to keep
# them untouched (a straight restore onto the same host).
REWRITE_ASSETS="${REWRITE_ASSETS:-1}"
SOURCE_ASSET_BASE="${SOURCE_ASSET_BASE:-https://aletokqglmxedwxtmbco.supabase.co/storage/v1/object/public/tours/}"

run() { "$PSQL" "$TARGET_DSN" -v ON_ERROR_STOP=1 -q -f "$1"; }

echo "1/4  roles, schemas, functions, policies"
for f in migrations/001_roles.sql migrations/002_auth_schema.sql migrations/003_storage_schema.sql \
         migrations/005a_public_tables.sql migrations/004_ows_private.sql \
         migrations/005_public_schema.sql migrations/006_grants.sql \
         migrations/007_fix_admin_overview.sql migrations/008_asset_origin.sql; do
  echo "     $f"
  run "$f"
done

echo "2/4  accounts (auth.users, auth.identities) - before the rows that reference them"
if [ -s data/20_auth_data.sql ]; then run data/20_auth_data.sql; else echo "     no export present: schema only (see data/README.md)"; fi

echo "3/4  application rows"
for f in data/21_public_data.sql data/22_storage_objects.sql; do
  if [ -s "$f" ]; then echo "     $f"; run "$f"; fi
done

if [ "$REWRITE_ASSETS" = "1" ] && [ "$SOURCE_ASSET_BASE" != "$STORAGE_PUBLIC_BASE" ]; then
  echo "     pointing asset URLs at ${STORAGE_PUBLIC_BASE}"
  "$PSQL" "$TARGET_DSN" -v ON_ERROR_STOP=1 -q \
    -v src="$SOURCE_ASSET_BASE" -v dst="$STORAGE_PUBLIC_BASE" <<'SQL'
update public.tours set data = replace(data::text, :'src', :'dst')::jsonb where data::text like '%' || :'src' || '%';
update public.companies set logo_url = replace(logo_url, :'src', :'dst') where logo_url like '%' || :'src' || '%';
SQL
fi

echo "4/4  deployment settings"
"$PSQL" "$TARGET_DSN" -v ON_ERROR_STOP=1 -q -c "alter role authenticator with password '${AUTHENTICATOR_PASSWORD}'"
"$PSQL" "$TARGET_DSN" -v ON_ERROR_STOP=1 -q <<SQL
select format('alter database %I set app.storage_public_base = %L', current_database(), '${STORAGE_PUBLIC_BASE}');
\gexec
SQL

echo "done"
