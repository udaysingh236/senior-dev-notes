# Layer 4 vs layer 7 load balancing: runnable examples

The code behind the snippets on the
[Layer 4 vs Layer 7 Load Balancing](https://seniordevnotes.in/traffic/proxy-lb-gateway-layers/)
page. Python 3.11+ and Node 20+, standard library only, nothing to install. No network: it is a
small deterministic simulation, so every run prints the same numbers.

| File | What it shows |
|---|---|
| `python/per_connection.py` / `js/per-connection.mjs` | Six backends that each finish 100 requests a second, clients on long-lived connections sending 60 a second each. Balancing per connection (layer 4) vs per request (layer 7, round robin and least outstanding requests), with one backend three times slower in the last case |

## Run

```bash
python3 python/per_connection.py
node js/per-connection.mjs
```

## What to expect (both print the same)

```text
A. 4 connections, 6 backends
  L4                     requests/s per backend [60, 60, 60, 60, 0, 0]  p95 10 ms
  L7 round robin         requests/s per backend [40, 40, 40, 40, 40, 40]  p95 10 ms
B. 8 connections, 6 backends
  L4                     requests/s per backend [120, 120, 60, 60, 60, 60]  p95 1,810 ms
  L7 round robin         requests/s per backend [80, 80, 80, 80, 80, 80]  p95 10 ms
C. 4 connections, backend 1 three times slower
  L7 round robin         requests/s per backend [40, 40, 40, 40, 40, 40]  p95 1,430 ms
  L7 least outstanding   requests/s per backend [24, 48, 48, 40, 40, 40]  p95 30 ms
```

Tested on 2026-12-08 with Python 3 and Node 22.
