#!/usr/bin/env bash
# Runs the database tests against a disposable database.
# With PGHOST set (CI), uses that server. Otherwise starts a temporary local cluster.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -z "${PGHOST:-}" ]; then
  bin=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)
  dir=$(mktemp -d)
  as_pg=()
  if [ "$(id -u)" = 0 ]; then chown postgres "$dir"; as_pg=(runuser -u postgres --); fi
  "${as_pg[@]}" "$bin/initdb" -D "$dir/data" -U postgres -A trust >/dev/null
  "${as_pg[@]}" "$bin/pg_ctl" -D "$dir/data" -l "$dir/log" -w \
    -o "-k $dir -c listen_addresses=''" start >/dev/null
  trap '"${as_pg[@]}" "$bin/pg_ctl" -D "$dir/data" -m immediate stop >/dev/null; rm -rf "$dir"' EXIT
  export PGHOST="$dir" PGUSER=postgres
fi

export PGDATABASE=codefest_test
psql -d postgres -q -v ON_ERROR_STOP=1 -c "drop database if exists $PGDATABASE" -c "create database $PGDATABASE"
psql -q -v ON_ERROR_STOP=1 -f tests/db/supabase-shim.sql
for f in supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -f "$f"; done
if [ $# -eq 0 ]; then set -- tests/db/*.test.mjs; fi
node --test --test-concurrency=1 "$@"
