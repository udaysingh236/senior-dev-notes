#!/usr/bin/env bash
# Show whether this Linux machine shrinks the congestion window of idle connections.
# 1 = on (the default): a quiet keep-alive connection falls back towards slow start.
# 0 = off: the window it learned is kept between bursts.
# To change it (needs root): sysctl -w net.ipv4.tcp_slow_start_after_idle=0
# Run: bash shell/idle.sh
echo '$ sysctl net.ipv4.tcp_slow_start_after_idle'
sysctl net.ipv4.tcp_slow_start_after_idle
