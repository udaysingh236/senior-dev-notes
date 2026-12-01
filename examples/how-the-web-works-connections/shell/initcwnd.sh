#!/usr/bin/env bash
# Raise the initial congestion window on a Linux server's default route from 10 to 30 packets.
# By default this only prints the command, built from your current default route.
# Run with --apply (as root) to change the route. A reboot or network restart undoes it.
# Run: bash shell/initcwnd.sh [--apply]
set -euo pipefail
if ! command -v ip >/dev/null; then
  echo "The ip tool (iproute2) is not installed here. The command would be:"
  echo "  ip route change default via <your gateway> dev <your interface> initcwnd 30"
  exit 0
fi
route=$(ip route show default | head -n 1)
if [ -z "$route" ]; then
  echo "No default route on this machine."
  exit 0
fi
via=$(awk '{for (i = 1; i < NF; i++) if ($i == "via") print $(i + 1)}' <<<"$route")
dev=$(awk '{for (i = 1; i < NF; i++) if ($i == "dev") print $(i + 1)}' <<<"$route")
cmd="ip route change default via $via dev $dev initcwnd 30"
echo "Current default route: $route"
if [ "${1:-}" = "--apply" ]; then
  $cmd
  ip route show default
else
  echo "Would run: $cmd"
fi
