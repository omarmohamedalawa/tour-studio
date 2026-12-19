#!/usr/bin/env bash
# run-tests.sh — build a throwaway database from this folder, bring the stack up
# on spare ports, and run the API flows against it. Needs the binaries named by
# PG_BIN / GOTRUE_BIN / POSTGREST_BIN, or docker (see db/README.md).
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
: "${PGHOST:=127.0.0.1}"; : "${PGPORT:=5432}"; : "${PGUSER:=postgres}"
TEST_DB="${TEST_DB:-tsdb_test}"
AUTH_PORT="${AUTH_PORT:-54332}"; REST_PORT="${REST_PORT:-54333}"; GATE_PORT="${GATE_PORT:-8091}"
DSN="postgres://${PGUSER}@${PGHOST}:${PGPORT}/${TEST_DB}"
BASE="https://localhost:${GATE_PORT}"
set -a; . local/.env.local; set +a

# The hardened frontend refuses to load images over plain http, so the local
# stack is served over TLS with a throwaway certificate.
CERT="$ROOT/local/.dev-cert.pem"; KEY="$ROOT/local/.dev-key.pem"
if [ ! -s "$CERT" ] || [ ! -s "$KEY" ]; then
  openssl req -x509 -newkey rsa:2048 -nodes -days 2 -subj "/CN=localhost" \
    -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" \
    -keyout "$KEY" -out "$CERT" >/dev/null 2>&1
  echo "made a local certificate in local/"
fi
# test-only: the certificate above is self-signed
export NODE_TLS_REJECT_UNAUTHORIZED=0

echo "building ${TEST_DB}"
"${PSQL:-psql}" "postgres://${PGUSER}@${PGHOST}:${PGPORT}/postgres" \
  -qc "select pg_terminate_backend(pid) from pg_stat_activity where datname = '${TEST_DB}' and pid <> pg_backend_pid();" \
  -c "drop database if exists ${TEST_DB};" -c "create database ${TEST_DB};"
TARGET_DSN="$DSN" STORAGE_PUBLIC_BASE="${BASE}/storage/v1/object/public/tours/" ./scripts/import.sh > /tmp/ts-import.log

echo "starting auth, rest, gateway on ${AUTH_PORT}/${REST_PORT}/${GATE_PORT}"
GOTRUE_DB_DRIVER=postgres DATABASE_URL="${DSN}?search_path=auth&sslmode=disable" GOTRUE_API_HOST=127.0.0.1 PORT="$AUTH_PORT" \
  API_EXTERNAL_URL="${BASE}/auth/v1" GOTRUE_SITE_URL="$BASE" GOTRUE_URI_ALLOW_LIST="${BASE}/**" \
  GOTRUE_JWT_SECRET="$JWT_SECRET" GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated \
  GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_DISABLE_SIGNUP=false \
  GOTRUE_MAILER_AUTOCONFIRM=true GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_LOG_LEVEL=error \
  "$GOTRUE_BIN" >/tmp/ts-gotrue.log 2>&1 &
GOTRUE_PID=$!
PGRST_DB_URI="postgres://authenticator:${AUTHENTICATOR_PASSWORD:-local-dev-authenticator}@${PGHOST}:${PGPORT}/${TEST_DB}" \
  PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$JWT_SECRET" PGRST_SERVER_HOST=127.0.0.1 \
  PGRST_SERVER_PORT="$REST_PORT" PGRST_LOG_LEVEL=error "$POSTGREST_BIN" >/tmp/ts-postgrest.log 2>&1 &
PGRST_PID=$!
PORT="$GATE_PORT" AUTH_TARGET="http://127.0.0.1:${AUTH_PORT}" REST_TARGET="http://127.0.0.1:${REST_PORT}" \
  SITE_DIR="$ROOT/.." STORAGE_DIR="$ROOT/data/files" JWT_SECRET="$JWT_SECRET" ANON_KEY="$ANON_KEY" \
  DATABASE_URL="$DSN" PUBLIC_BASE="$BASE" TLS_CERT="$CERT" TLS_KEY="$KEY" \
  node local/gateway.mjs >/tmp/ts-gateway.log 2>&1 &
GATE_PID=$!
trap 'kill $GOTRUE_PID $PGRST_PID $GATE_PID 2>/dev/null || true' EXIT

for i in $(seq 1 40); do
  if curl -sfk -m 1 "$BASE/rest/v1/company_brand?select=slug&limit=1" -H "apikey: $ANON_KEY" >/dev/null; then break; fi
  sleep 0.5
done

BASE="$BASE" ANON_KEY="$ANON_KEY" SERVICE_KEY="$SERVICE_KEY" TEST_DSN="$DSN" PSQL="${PSQL:-psql}" node tests/api.mjs
echo
BASE="$BASE" ANON_KEY="$ANON_KEY" node tests/isolation.mjs

if [ -n "${CHROME:-}" ]; then
  echo
  BASE="$BASE" CHROME="$CHROME" node tests/e2e.mjs
fi
