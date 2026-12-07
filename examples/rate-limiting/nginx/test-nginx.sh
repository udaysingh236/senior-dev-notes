#!/usr/bin/env bash
# Starts nginx with nginx.conf from this folder and sends the same burst of 8 requests, all at
# once, to two locations: one with `burst=4` and one with `burst=4 nodelay`. Prints each
# response's status and how many seconds after the burst it arrived. Needs nginx and curl on
# the PATH (or set NGINX_BIN=/path/to/nginx). Not NGINX: nginx itself reads that name.
set -euo pipefail
cd "$(dirname "$0")"
NGINX_BIN="${NGINX_BIN:-nginx}"
mkdir -p logs

"$NGINX_BIN" -p "$PWD" -c "$PWD/nginx.conf" -t 2>&1 | tail -1
"$NGINX_BIN" -p "$PWD" -c "$PWD/nginx.conf"
trap '"$NGINX_BIN" -p "$PWD" -c "$PWD/nginx.conf" -s stop 2>/dev/null' EXIT
sleep 0.5

# Sends 8 requests in parallel to one path and prints "status after-seconds", sorted by time.
burst() {
  local urls=()
  for _ in $(seq 8); do urls+=(-o /dev/null "http://127.0.0.1:8088/$1/products"); done
  curl -s --parallel --parallel-max 8 -w '%{http_code} %{time_total}\n' "${urls[@]}" |
    sort -k2,2n -k1,1n | awk '{ printf "  %s after %.1f s\n", $1, $2 }'
}

echo "burst=4, 8 requests at once:"
burst queued
echo "burst=4 nodelay, the same 8 requests:"
burst nodelay

# With nodelay, the places the burst used still free up at 1 a second.
one() { curl -s -o /dev/null -w '  %{http_code}\n' "http://127.0.0.1:8088/nodelay/products"; }
sleep 0.5
echo "nodelay, 1 more request half a second after the burst:"
one
sleep 0.6
echo "nodelay, 1 more request about a second after the burst:"
one
