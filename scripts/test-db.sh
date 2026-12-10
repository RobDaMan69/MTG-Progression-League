#!/usr/bin/env bash
# Runs the migrations and the policy tests against a throwaway local Postgres.
# Needs Postgres 15+ binaries (initdb, pg_ctl, psql) on this machine.
set -euo pipefail
cd "$(dirname "$0")/.."
BIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)
DIR=$(mktemp -d)
trap '"$BIN/pg_ctl" -D "$DIR/data" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$DIR"' EXIT
run() { if [ "$(id -u)" = 0 ]; then su postgres -s /bin/bash -c "$*"; else bash -c "$*"; fi; }
chmod 777 "$DIR"
run "$BIN/initdb -D $DIR/data -A trust -U postgres >/dev/null"
run "$BIN/pg_ctl -D $DIR/data -o '-k $DIR -c listen_addresses=' -l $DIR/log start >/dev/null"
PSQL="psql -o /dev/null -h $DIR -U postgres -v ON_ERROR_STOP=1 -q -X"
$PSQL -c 'create database t' 
for f in supabase/tests/supabase_stub.sql supabase/migrations/*.sql supabase/tests/*_test.sql; do
  echo "== $f"
  $PSQL -d t -f "$f"
done
echo "All database tests passed."
