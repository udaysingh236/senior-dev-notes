# Load balancer filters: runnable examples

The code behind the snippets and numbers on the
[Load Balancer Filters: Subsets, Zones and Ejection](https://seniordevnotes.in/traffic/load-balancing-filters/) page.
Python 3.11+ and Node 22+, standard library only, nothing to install.

| File | What it shows |
|---|---|
| `python/subsets.py` / `js/subsets.mjs` | 300 frontends, 300 backends, subsets of 10: clients per backend for deterministic subsetting and rendezvous hashing, and how many connections move when one backend is removed |

## Run

```bash
python python/subsets.py
node js/subsets.mjs
```

Both use the same seeded random generator (mulberry32) and print identical output.

Tested on 2026-12-01 with Python 3.13 and Node 22.23 on Linux.
