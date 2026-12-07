#!/usr/bin/env bash
# Starts a throwaway PostgreSQL and a PgBouncer that uses pgbouncer.ini from this folder, then:
#   1. runs the same 10 clients through session mode and transaction mode, 4 server connections each;
#   2. shows session state leaking between clients in transaction mode, and the safe forms;
#   3. runs a driver that prepares statements, with prepared statement tracking off and on.
# Needs PostgreSQL 16+ (initdb, pg_ctl, psql, pgbench) and PgBouncer 1.21+. Run as a normal user.
# Usage: ./modes.sh [work directory]   (default: a new temporary directory). Takes about 30 s.
set -euo pipefail
cd "$(dirname "$0")"
PG_BIN=${PG_BIN:-$(dirname "$(command -v pg_ctl || echo /usr/lib/postgresql/16/bin/pg_ctl)")}
export PATH="$PG_BIN:$PATH"
DIR=${1:-$(mktemp -d)}
PORT=5499

initdb -D "$DIR/data" -A trust -U postgres > /dev/null
pg_ctl -D "$DIR/data" -l "$DIR/postgres.log" -w -o "-p $PORT -k $DIR -c listen_addresses=localhost" \
  start > /dev/null
cleanup() {
  [ -f "$DIR/pgbouncer.pid" ] && kill "$(cat "$DIR/pgbouncer.pid")" 2> /dev/null || true
  pg_ctl -D "$DIR/data" -m fast stop > /dev/null
}
trap cleanup EXIT
createdb -h "$DIR" -p $PORT -U postgres shop

# The page's file, pointed at our database, with two extra entries for the experiments:
# shop_session (the same database in session mode, 4 server connections) and shop_tx (transaction
# mode, 4) for experiment 1, and shop_one (one server connection, so every client shares it).
start_bouncer() {
  [ -f "$DIR/pgbouncer.pid" ] && kill "$(cat "$DIR/pgbouncer.pid")" 2> /dev/null && sleep 1
  sed -e "s/port=5432/port=$PORT/" \
      -e "s|^auth_type = .*|auth_type = trust|" \
      -e "s|^auth_file = .*|auth_file = $DIR/userlist.txt|" \
      -e "s|^max_prepared_statements = .*|max_prepared_statements = $1|" \
      -e "/^shop = /a shop_session = host=127.0.0.1 port=$PORT dbname=shop pool_mode=session pool_size=4\nshop_tx = host=127.0.0.1 port=$PORT dbname=shop pool_size=4\nshop_one = host=127.0.0.1 port=$PORT dbname=shop pool_size=1" \
      pgbouncer.ini > "$DIR/pgbouncer.ini"
  printf 'unix_socket_dir =\nlogfile = %s/pgbouncer.log\npidfile = %s/pgbouncer.pid\n' "$DIR" "$DIR" \
    >> "$DIR/pgbouncer.ini"
  pgbouncer -d "$DIR/pgbouncer.ini"
  sleep 1
}
echo '"postgres" ""' > "$DIR/userlist.txt"
start_bouncer 200
B="-h 127.0.0.1 -p 6432 -U postgres"
pgbouncer --version | head -1

echo
echo '== 1. Same clients, two pool modes: 10 clients, 4 server connections'
echo '   each client runs 3 short transactions with 200 ms of idle time after each one'
printf 'BEGIN;\nSELECT 1;\nEND;\n\\sleep 200 ms\n' > "$DIR/client.sql"
for db in shop_session shop_tx; do
  start=$(date +%s%N)
  pgbench -n -c 10 -j 10 -t 3 -f "$DIR/client.sql" $B $db > /dev/null 2>&1
  end=$(date +%s%N)
  printf '   %-13s all 10 clients done in %5d ms\n' "$db" $(( (end - start) / 1000000 ))
done

echo
echo '== 2. Transaction mode and session state (shop_one: every client gets the same server connection)'
psql $B -X -At shop_one -c "set statement_timeout = 50" \
  -c "select 'client A: backend ' || pg_backend_pid() || ', ran SET statement_timeout = 50'" | grep -v '^SET'
psql $B -X -At shop_one \
  -c "select 'client B: backend ' || pg_backend_pid() || ', statement_timeout ' || current_setting('statement_timeout')" \
  -c "select pg_sleep(0.1)" 2>&1 | sed '/^ERROR/s/^/client B: /' || true
psql $B -X -At shop_one -c "select pg_advisory_lock(42)" > /dev/null
psql $B -X -At shop_one -c "select 'client C took advisory lock 42 and disconnected; held by backend ' || pid from pg_locks where locktype = 'advisory'"
# Clean the shared connection by hand (RESET ALL, unlock) before showing the safe forms.
psql $B -X -At shop_one -c "reset all" -c "select pg_advisory_unlock_all()" > /dev/null
echo '-- the safe forms, scoped to one transaction:'
psql $B -X -At shop_one -c "begin; set local statement_timeout = 50; select pg_advisory_xact_lock(42); commit;" > /dev/null
psql $B -X -At shop_one \
  -c "select 'client D: statement_timeout ' || current_setting('statement_timeout') || ', advisory locks held: ' || count(*) from pg_locks where locktype = 'advisory'"

echo
echo '== 3. A driver that prepares every query (pgbench -M prepared, 16 clients, 5 s)'
printf '\\set id random(1, 1000)\nSELECT :id + 1;\n' > "$DIR/select.sql"
for maxprep in 0 200; do
  start_bouncer $maxprep
  result=$(pgbench -n -T 5 -c 16 -j 4 -M prepared -f "$DIR/select.sql" $B shop 2>&1 \
    | grep -m1 -oE 'prepared statement "[^"]+" (does not exist|already exists)|tps = [0-9]+' || true)
  echo "   max_prepared_statements = $maxprep: $result"
done
