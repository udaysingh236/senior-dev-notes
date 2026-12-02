# TCP flow and congestion control: runnable examples

The code behind the snippet and outputs on the
[TCP flow and congestion control](https://seniordevnotes.in/networking/tcp-vs-udp-congestion-control/)
page. Python 3.11+ and Node 20+, standard library only, no network needed.

| File (Python / JavaScript) | What it shows |
|---|---|
| `slow_start.py` / `slow-start.mjs` | Round trips a response needs on a cold connection (slow start from 10 segments) and a warm one (window already one bandwidth-delay product), on two link speeds; and the Mathis estimate of speed under steady loss |

## Run

```bash
python python/slow_start.py
node js/slow-start.mjs
```

## What to expect

Both print the same numbers: 3 round trips for 100 KB and 7 for 1 MB on a cold connection, on either
link; 1 or 2 on a warm one. Only at 10 MB does the link speed change the count. Under 1% loss with a
100 ms round trip, about 1.4 Mbit/s whatever the link.

Tested on 2026-12-01 with Python 3 and Node on Linux 6.18 (a container).
