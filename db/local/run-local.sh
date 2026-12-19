#!/usr/bin/env bash
# run-local.sh — the same stack as docker-compose.yml, run as plain processes,
# for a machine that has the binaries instead of docker.
#
#   PG_BIN=/usr/lib/postgresql/17/bin GOTRUE_BIN=gotrue POSTGREST_BIN=postgrest \
#     ./local/run-local.sh
#
# First run initialises .pgdata and imports; later runs reuse it (--reset wipes).
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"

PG_BIN="${PG_BIN:-}"
[ -n "$PG_BIN" ] || PG_BIN="$(dirname "$(command -v initdb || command -v pg_ctl || echo /usr/bin/initdb)")"
GOTRUE_BIN="${GOTRUE_BIN:-gotrue}"
POSTGREST_BIN="${POSTGREST_BIN:-postgrest}"
PGPORT="${PGPORT:-54329}"
DB="${DB:-tourstudio}"
PORT="${PORT:-8080}"
AUTH_PORT="${AUTH_PORT:-54331}"
REST_PORT="${REST_PORT:-54330}"
BASE="http://localhost:${PORT}"
PGDATA="$ROOT/.pgdata"

if [ "${1:-}" = "--reset" ]; then
  [ -d "$PGDATA" ] && "$PG_BIN/pg_ctl" -D "$PGDATA" stop -m fast || true
  rm -rf "$PGDATA"
fi

if [ ! -s local/.env.local ]; then node local/keys.mjs local/.env.local; fi
set -a; . local/.env.local; set +a

if [ ! -d "$PGDATA" ]; then
  echo "initialising $PGDATA"
  "$PG_BIN/initdb" -D "$PGDATA" -U postgres --auth=trust -E UTF8 >/dev/null
fi
"$PG_BIN/pg_ctl" -D "$PGDATA" -o "-p ${PGPORT} -k /tmp -c listen_addresses=127.0.0.1" -l "$ROOT/.pgdata.log" status >/dev/null 2>&1 \
  || "$PG_BIN/pg_ctl" -D "$PGDATA" -o "-p ${PGPORT} -k /tmp -c listen_addresses=127.0.0.1" -l "$ROOT/.pgdata.log" start
DSN="postgres://postgres@127.0.0.1:${PGPORT}/${DB}"

if ! psql "postgres://postgres@127.0.0.1:${PGPORT}/postgres" -tAc "select 1 from pg_database where datname='${DB}'" | grep -q 1; then
  psql "postgres://postgres@127.0.0.1:${PGPORT}/postgres" -qc "create database ${DB}"
fi
if ! psql "$DSN" -tAc "select to_regclass('public.tours')" | grep -q tours; then
  TARGET_DSN="$DSN" STORAGE_PUBLIC_BASE="${BASE}/storage/v1/object/public/tours/" ./scripts/import.sh
fi

echo "starting auth, rest and gateway"
GOTRUE_DB_DRIVER=postgres DATABASE_URL="${DSN}?search_path=auth&sslmode=disable" GOTRUE_API_HOST=127.0.0.1 \
  PORT="$AUTH_PORT" API_EXTERNAL_URL="${BASE}/auth/v1" GOTRUE_SITE_URL="$BASE" GOTRUE_URI_ALLOW_LIST="${BASE}/**" \
  GOTRUE_JWT_SECRET="$JWT_SECRET" GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated \
  GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_DISABLE_SIGNUP=false GOTRUE_MAILER_AUTOCONFIRM=true \
  GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_LOG_LEVEL=warn "$GOTRUE_BIN" &
AUTH_PID=$!
PGRST_DB_URI="postgres://authenticator:${AUTHENTICATOR_PASSWORD:-local-dev-authenticator}@127.0.0.1:${PGPORT}/${DB}" \
  PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$JWT_SECRET" PGRST_SERVER_HOST=127.0.0.1 \
  PGRST_SERVER_PORT="$REST_PORT" "$POSTGREST_BIN" &
REST_PID=$!
PORT="$PORT" AUTH_TARGET="http://127.0.0.1:${AUTH_PORT}" REST_TARGET="http://127.0.0.1:${REST_PORT}" \
  SITE_DIR="$ROOT/.." STORAGE_DIR="$ROOT/data/files" JWT_SECRET="$JWT_SECRET" ANON_KEY="$ANON_KEY" \
  DATABASE_URL="$DSN" PUBLIC_BASE="$BASE" node local/gateway.mjs &
GATE_PID=$!
trap 'kill $AUTH_PID $REST_PID $GATE_PID 2>/dev/null || true' INT TERM EXIT

sleep 3
echo
echo "studio:    $BASE"
echo "rest:      $BASE/rest/v1/company_brand"
echo "auth:      $BASE/auth/v1/health"
echo "postgres:  postgres://postgres@127.0.0.1:${PGPORT}/${DB}  (stop with $PG_BIN/pg_ctl -D $PGDATA stop)"
wait
