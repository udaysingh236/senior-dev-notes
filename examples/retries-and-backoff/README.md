# Retries, exponential backoff and jitter: runnable examples

The code behind the snippets and numbers on the
[Retries, Exponential Backoff and Jitter](https://seniordevnotes.in/resilience/retries-and-backoff/) page.

| File | What it shows |
|---|---|
| `python/retries.py`, `js/retries.mjs` | A naive retry loop, a correct one (transient errors only, capped exponential backoff with full jitter, inside a deadline, honouring Retry-After) and the same with a 10% retry budget, each run for 10,000 requests against a dependency failing 5%, 20% and 100% of the time |
| `python/urllib3_retry.py` | Decodes a real urllib3 `Retry` setting: the waits it sleeps before each retry and which requests it retries. Needs urllib3 2.x (it comes with `requests`) |
| `grpc-service-config.json`, `python/grpc_config.py` | The gRPC service config decoded on the page, and a script that prints its attempts, jittered wait ranges and throttling threshold using gRPC's rules (no gRPC needed) |
| `python/jitter_storm.py`, `js/jitter-storm.mjs` | 600 clients that fail at the same moment and retry against a server that completes 60 attempts per 100 ms: no jitter, ±20% jitter and full jitter. The same model draws the jitter diagram on the page |

## Run

```bash
cd python && python3 retries.py && python3 jitter_storm.py
python3 urllib3_retry.py && python3 grpc_config.py
cd js && node retries.mjs && node jitter-storm.mjs
```

Python 3.11+ or Node 20+, nothing else. Each file runs in about a second: the dependency and the
clock are fakes, and `sleep` moves a virtual clock forward instead of waiting. Both languages use
the same seeded generator (Mulberry32), so they print identical numbers.

## Expected output

```text
 failing  policy    succeeded  attempts/request
      5%  naive       100.00%              1.05
      5%  backoff     100.00%              1.05
      5%  budget      100.00%              1.05
     20%  naive        99.84%              1.26
     20%  backoff      99.84%              1.26
     20%  budget       87.58%              1.10
    100%  naive         0.00%              4.00
    100%  backoff       0.00%              4.00
    100%  budget        0.00%              1.10

jitter   done in 12 s   last success   attempts   busiest retry slot
none        300/600          8 s      2,400            540
±20%        600/600        4.2 s      1,697            282
full        600/600        2.5 s      1,435            134
```

`urllib3_retry.py`:

```text
before retry 1: sleep 0.0 s
before retry 2: sleep 0.2 s
before retry 3: sleep 0.4 s
after attempt 4 fails: MaxRetryError
retry a 503 on GET?  True
retry a 503 on POST? False
retry a 404 on GET?  False
```

`grpc_config.py`:

```text
attempts: 3 (1 first try + 2 retries)
before retry 1: 0.08 to 0.12 s (±20% around 0.1 s)
before retry 2: 0.16 to 0.24 s (±20% around 0.2 s)
retried status codes: UNAVAILABLE
retries stop when the count falls to 5
the count holds steady at a failure rate of 9.1%
```

The two decoding scripts were run on 2026-12-07 with Python 3.13 and urllib3 2.8.0.
Tested on 2026-11-06 with Python 3.13 and Node 22.22 on Linux.
