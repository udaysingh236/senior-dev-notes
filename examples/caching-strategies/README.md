# Caching strategies: runnable examples

The code behind the snippets and numbers on the
[Caching Strategies](https://seniordevnotes.in/caching/caching-strategies/) page.
Python 3.11+ and Node 22+, standard library only, nothing to install. The Redis demo needs
`redis-server` and `redis-cli` (tested with Redis 7.0).

The eviction policies (LRU, LFU, W-TinyLFU, S3-FIFO, SIEVE) moved with their page to
[`../caching-strategies-eviction`](../caching-strategies-eviction/).

| File | What it shows |
|---|---|
| `python/read_through.py` / `js/read-through.mjs` | 200 requests miss the same key at once: cache-aside sends 200 database reads, a read-through cache that coalesces misses sends 1 |
| `python/race.py` / `js/race.mjs` | Cache-aside writes racing reads: the classic interleavings replayed step by step, then one hot key for 10 simulated minutes measuring how long the cache stays outdated with set on write, delete on write and versioned markers |
| `redis/versioned_set.lua` | A Lua script that stores a cache entry only if its version is newer than what the cache holds; writers use it to leave a marker instead of `DEL` |
| `redis/demo.sh` | Replays the reader/writer race against a throwaway Redis on port 6390, and prints the default `maxmemory-policy` |

## Run

```bash
python python/read_through.py
node js/read-through.mjs
python python/race.py
node js/race.mjs
cd redis && ./demo.sh
```

Each Python/JavaScript pair prints identical output (`race` uses the same seeded random generator,
mulberry32, in both languages).

Tested on 2026-12-01 with Python 3, Node 22 and Redis 7.0.15 on Linux.
