# Load balancing: runnable examples

The code behind the snippets and numbers on the
[Load Balancing](https://seniordevnotes.in/traffic/load-balancing/) page.
Python 3.11+ and Node 22+, standard library only, nothing to install.

| File | What it shows |
|---|---|
| `python/tiny.py` / `js/tiny.mjs` | The toy pool from Part 1: three backends, one request a second. Round robin with C at 2 s, 3 s and 6 s per request, then "fewest held" with C at 6 s, printing who holds what after every request |
| `python/weighted.py` / `js/weighted.mjs` | Weighted round robin for weights 5, 1, 1: in blocks (`a a a a a b c`) and nginx's smooth version (`a a b a c a a`), with the counters at every step |
| `python/fleet.py` / `js/fleet.mjs` | Eight backends, one 3× slower, at 70% load behind 1 or 50 balancers: p50, p99 and the slow backend's share for round robin, least loaded and P2C on a shared table refreshed every 500 ms, P2C on each balancer's own counts, and P2C with peak EWMA; then p99 as the shared table ages from live to 500 ms |

The subsetting example moved to [`../load-balancing-filters`](../load-balancing-filters/).

## Run

```bash
python python/tiny.py
node js/tiny.mjs
python python/weighted.py
node js/weighted.mjs
python python/fleet.py      # about 2 s
node js/fleet.mjs
```

Each pair prints identical output (`fleet` uses the same seeded random generator, mulberry32, in
both languages).

Tested on 2026-12-01 with Python 3.13 and Node 22.23 on Linux.
