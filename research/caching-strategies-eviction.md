# Research: Cache eviction policies

Slug: `caching/caching-strategies-eviction` · single topic · sub-page of `caching-strategies`,
split out on 2026-12-01 under standing feedback 19. The facts and numbers below were researched for
the parent page in October and November 2026 (see `research/caching-strategies.md`) and moved here
with the eviction sections; the December additions are marked.

## Angle

Explainers stop at "use LRU", or list policies as feature tables. This page runs every policy on the
same three-key cache and the same short lists of reads, with the cache's state after every read,
from FIFO (a queue the reader knows) to SIEVE (the cleverest), then compares them on long Zipf runs.
It decodes the Redis settings the reader will actually set.

## Key facts

- Redis eviction: `maxmemory-policy` values noeviction, allkeys-lru, allkeys-lfu, allkeys-random,
  volatile-lru, volatile-lfu, volatile-random, volatile-ttl. Default `noeviction`. LRU is
  approximated by sampling `maxmemory-samples` keys (default 5) with a pool of candidates.
  https://redis.io/docs/latest/develop/reference/eviction/ (living docs, checked October 2026)
- Redis LFU (December 2026, checked against source): `LFULogIncr` in
  https://github.com/redis/redis/blob/7.0/src/evict.c increments with probability
  1 / ((counter − LFU_INIT_VAL) × lfu_log_factor + 1), LFU_INIT_VAL = 5 (`server.h`);
  `LFUDecrAndReturn` subtracts one per elapsed `lfu-decay-time` period. `redis.conf` (7.0) gives the
  table: factor 10 → 100 hits = 10, 1,000 = 18, 100K = 142, 1M = 255; the initial value 5 gives
  new objects "a chance to accumulate hits". Note: the redis.conf comment says decay "divided by two
  (or decremented if <= 10)" and "0 decays every time it is scanned", but the 7.0 code decrements by
  the number of periods and never decays when the setting is 0. The page therefore avoids the 0 case
  and compares 1 with 60.
- Caffeine W-TinyLFU: 1% LRU window, main SLRU (20% probation, 80% protected), TinyLFU admission
  (candidate replaces victim only if its estimate is higher), 4-bit count-min sketch about 8 bytes
  per entry, counters halved after 10 × maximum size samples, window tuned by hill climbing.
  https://github.com/ben-manes/caffeine/wiki/Efficiency (living docs, checked October 2026)
- S3-FIFO (SOSP 2023): small 10%, main 90%, ghost; quick demotion; 6,594 traces from 14 datasets;
  lowest mean miss ratio on 10 of 14; about 6× the throughput of optimised LRU at 16 threads.
  https://dl.acm.org/doi/10.1145/3600006.3613147
- SIEVE (NSDI 2024): one FIFO, visited bit, hand moving from tail (oldest) towards head; new
  objects inserted at the head; hits only set the bit.
  https://www.usenix.org/conference/nsdi24/presentation/zhang-yazhuo
- Twitter (OSDI 2020): 153 clusters; skewed popularity; FIFO close to LRU on many workloads; TTL
  often defines the working set. https://www.usenix.org/conference/osdi20/presentation/yang
- CacheLib (OSDI 2020): Meta's caching engine, DRAM plus flash, 70+ services.
  https://www.usenix.org/conference/osdi20/presentation/berg

## Our numbers

- Zipf s = 1, 10,000 keys: 1 + … + 1/100 = 5.19, … + 1/1,000 = 7.49, … + 1/10,000 = 9.79, so the
  top 100 keys get 53.0% and the top 1,000 76.5%.
- `policies.py` / `policies.mjs` (re-run 2026-12-01, identical output): 10% cache, steady LRU 67.6,
  LFU 73.2, W-TinyLFU 74.2, S3-FIFO 73.7; batch job 58.8 / 72.7 / 73.5 / 74.2; popularity flip 67.5 /
  37.2 / 71.5 / 72.5; best static 76.5. W-TinyLFU at 5% hits 67.1%. LRU's misses 32.4% vs 25.8%:
  1.26×. With the batch job LRU's misses 41.2% vs 32.4% steady: 1.27×. W-TinyLFU's 20% fewer misses
  than LRU (1 − 25.8 ÷ 32.4 = 0.20) is the "a fifth fewer" in the opening.
- `trace.py` / `trace.mjs` (new, 2026-12-01, identical output), cache of 3: `A B C A D A` FIFO 1,
  LRU 2 hits; `A B A B C X A Y B Z A B` FIFO 3, LRU 3, LFU 6, W-TinyLFU (exact counts) 6, S3-FIFO 6,
  SIEVE 5; `A A A A B C D E F D E F D E F` LRU 9, LFU 3. Re-run 2026-12-07 with all six policies on all
  three lists (reviewer request): first list FIFO 1, all others 2; third list FIFO 9, LRU 9, LFU 3,
  W-TinyLFU 3, S3-FIFO 6, SIEVE 3. The page explains why the third list contradicts the long run
  (no halving in the toy W-TinyLFU, S3-FIFO's ghost list needs a few misses, SIEVE's hand reaches the
  new keys before wrapping to A) and teaches aging with a separate illustrative table.
- `redis/demo.sh` (new, Redis 7.0.15): 20,000 keys of 1 KB into 4 MB. noeviction: 17,039 errors,
  2,961 keys stored. allkeys-lfu (`cache.conf`): 0 errors, about 2,915 keys stored (varies by a few
  keys between runs because eviction samples at random).

## Misconceptions

- "LFU is the frequency-aware fix for LRU." Without aging it keeps yesterday's hot keys.
- "Eviction and expiry are the same." Eviction is about being full; expiry about being wrong.
- "A volatile- policy is safer." With no TTLs it never evicts and refuses writes when full.
- "Bigger cache is the fix." Under Zipf each extra slice of memory buys less.

## Further reading (with years)

- Yang et al., FIFO queues are all you need for cache eviction (SOSP 2023)
- Zhang et al., SIEVE is simpler than LRU (NSDI 2024)
- Yang, Yue, Rashmi, A large scale analysis of hundreds of in-memory cache clusters at Twitter (OSDI 2020)
- Berg et al., The CacheLib caching engine (OSDI 2020)
- Redis docs: key eviction (living, checked October 2026)
- Redis source: evict.c and redis.conf, 7.0 branch (2022, checked December 2026)
- Caffeine wiki: Efficiency (living, checked October 2026)

## Fresher read (2026-12-01)

Read top to bottom as a final-year student who has read the parent page. Found and fixed:

- The opening said "a quarter fewer reads"; the run gives about a fifth fewer (LRU sends 26% more,
  which is W-TinyLFU sending 20% fewer). Fixed.
- The admission example left C's read count out, so it was unclear why B was the key to evict.
- "Part 2 has the numbers" for one-hit wonders pointed nowhere; now points to the S3-FIFO section.
- 1/k<sup>s</sup> used a power with no refresher; now says what k<sup>s</sup> means with s = 2 and
  s = 1.
- "Redis LFU fixes both problems, scans and..." implied LFU did not already resist scans; reworded.
- W-TinyLFU's "ten times the cache size" got a worked case (every 10,000 reads for 1,000 keys).
- S3-FIFO's ghost row did not say why C's name disappeared; it now says the ghost list holds two
  names here.

Second read: list empty. The three-sentence explanation after Part 1 alone: "When a cache is full it
must throw a key out, and the policy guesses which one won't be read again. LRU throws out the one
read longest ago, so a batch job reading keys once pushes out the popular ones; LFU throws out the
one read least, so keys popular yesterday never leave. Newer policies like W-TinyLFU, S3-FIFO and
SIEVE use both clues and drop keys read only once, so they handle both."

## Review fixes (2026-12-07)

Newbie reviewer: filled the side-by-side hit table for all six policies; showed 25.8 ÷ 32.4 ≈ 0.80
and 32.4 ÷ 25.8 ≈ 1.26 as the same pair; worked out the count-min sketch's 8 bytes per entry
(16 four-bit counters per 64-bit word, about one word per entry, as Caffeine's FrequencySketch sizes
its table to the cache's maximum size); fixed the sim caption (S3-FIFO is not frequency-aware);
expanded the name Window TinyLFU; moved the neighbours to the end; cut repeats of "eviction is not
expiry" and "26% more". List empty after re-read.

## Count-min sketch size, checked against source (2026-12-07)

https://github.com/ben-manes/caffeine/blob/master/caffeine/src/main/java/com/github/benmanes/caffeine/cache/FrequencySketch.java (master, checked 2026-12-07): "16 counters per slot" in a `long[]` whose length equals the
cache's maximum size rounded up to a power of two (`new long[Caffeine.ceilingPowerOfTwo(maximum)]`),
depth four, counters capped at 15, sample size 10 × maximum. So one 8-byte word per entry (up to 16
bytes per entry just under a power of two). The page's example now uses 1,024 words = 8,192 bytes.
