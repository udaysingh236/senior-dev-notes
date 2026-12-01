# Slow start, connection reuse and head-of-line blocking: runnable examples

The code behind every snippet on the
[Slow Start, Connection Reuse and Head-of-Line Blocking](https://seniordevnotes.in/foundations/how-the-web-works-connections/)
page. Python 3.11+ and Node 20+, standard library only, nothing to install.

| File | What it shows | Network? |
|---|---|---|
| `python/slow_start.py` / `js/slow-start.mjs` | The page's state tables: slow start for 10, 30 and 100 KB; initial window 10 vs 30; one loss under CUBIC (70%) vs Reno (50%); 16 KB vs 4 KB TLS records; the Linux idle reset on and off | No |
| `shell/idle.sh` | Reads `net.ipv4.tcp_slow_start_after_idle` on a Linux machine | No |
| `shell/initcwnd.sh` | Prints (or, with `--apply` as root, runs) the `ip route` command that raises the initial window to 30 | No |

## Run

```bash
python python/slow_start.py
node js/slow-start.mjs
bash shell/idle.sh
bash shell/initcwnd.sh          # prints the command only
```

## What to expect

- `slow_start` is arithmetic, so Python and Node print identical output everywhere. Its loss model
  is the same simplification as the page's simulation: one cut, then one packet more per round trip.
- `idle.sh` prints `= 1` on a default Linux install.
- `initcwnd.sh` never changes anything without `--apply`. Where the `ip` tool is missing (some
  containers), it prints the command's shape instead.

Run on 2026-12-01 with Python 3.13 and Node 22 on Linux. `idle.sh` printed
`net.ipv4.tcp_slow_start_after_idle = 1`; `initcwnd.sh` ran in a container without `ip`, so it
printed the command's shape.
