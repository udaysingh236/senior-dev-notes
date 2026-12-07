#!/bin/sh
# Writes the same 20,000 keys of 1 KB (about 20 MB) into a Redis limited to 4 MB, twice:
# once with the default policy, noeviction, and once with cache.conf (allkeys-lfu).
# Eviction samples keys at random, so the second count can differ by a few keys between runs.
# Needs redis-server and redis-cli on PATH. Uses a throwaway server on port 6391.
set -e
cd "$(dirname "$0")"
value=$(head -c 1000 /dev/zero | tr '\0' 'x')

commands() {
  awk -v v="$value" 'BEGIN { for (i = 1; i <= 20000; i++) {
    k = "product:" i
    printf "*3\r\n$3\r\nSET\r\n$%d\r\n%s\r\n$%d\r\n%s\r\n", length(k), k, length(v), v } }'
}

run() {
  redis-server "$@" --port 6391 --save '' --daemonize yes > /dev/null
  sleep 0.3
  result=$(commands | redis-cli -p 6391 --pipe 2>&1 | tail -1)
  policy=$(redis-cli -p 6391 CONFIG GET maxmemory-policy | tail -1)
  keys=$(redis-cli -p 6391 DBSIZE)
  echo "$policy: $result"
  echo "  keys in the cache at the end: $keys"
  redis-cli -p 6391 SHUTDOWN NOSAVE > /dev/null 2>&1 || true
  sleep 0.3
}

run --maxmemory 4mb
run ./cache.conf
