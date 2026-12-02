# Cache eviction policies: runnable examples

The code behind the snippets, tables and numbers on the
[Cache Eviction Policies](https://seniordevnotes.in/caching/caching-strategies-eviction/) page.
Python 3.11+ and Node 22+, standard library only, nothing to install. The Redis demo needs
`redis-server` and `redis-cli` (tested with Redis 7.0).

| File | What it shows |
|---|---|
| `python/trace.py` / `js/trace.mjs` | FIFO, LRU, LFU, W-TinyLFU (exact counts in place of the sketch), S3-FIFO and SIEVE on a cache of three keys, printing the cache after every read: the page's step-by-step tables |
| `python/policies.py` / `js/policies.mjs` | LRU, LFU, W-TinyLFU (simplified) and S3-FIFO on 10,000 Zipf-popular keys, at 1%, 5% and 10% cache sizes: steady traffic, a batch job reading one-time keys, and popularity flipping halfway |
| `redis/cache.conf` | The eviction settings for a Redis used as a pure cache (`allkeys-lfu` and the LFU tuning lines) |
| `redis/demo.sh` | Writes 20,000 keys of 1 KB into a Redis limited to 4 MB, with the default `noeviction` and then with `cache.conf`, on a throwaway server on port 6391 |

## Run

```bash
python python/trace.py
node js/trace.mjs
python python/policies.py   # about 10 s
node js/policies.mjs        # about 2 s
cd redis && ./demo.sh
```

Each Python/JavaScript pair prints identical output (`policies` uses the same seeded random
generator, mulberry32, in both languages).

Tested on 2026-12-01 with Python 3.13, Node 22 and Redis 7.0.15 on Linux.
