#!/usr/bin/env bash
# Runs once, inside the postgres container, on an empty data directory:
# build the schema and load whatever export is present.
set -euo pipefail
export TARGET_DSN="postgres://${POSTGRES_USER}:${POSTGRES_PASSWORD}@127.0.0.1:5432/${POSTGRES_DB}"
export PSQL=psql
export AUTHENTICATOR_PASSWORD="${AUTHENTICATOR_PASSWORD:-local-dev-authenticator}"
export STORAGE_PUBLIC_BASE="${PUBLIC_BASE:-http://localhost:8080}/storage/v1/object/public/tours/"
exec /db/scripts/import.sh
