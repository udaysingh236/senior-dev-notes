# Retries, exponential backoff and jitter — research notes

Track: resilience · slug: `retries-and-backoff` · researched 2026-11-06. Vendor sites
(docs.aws.amazon.com, envoyproxy.io, grpc.io, brooker.co.za) are not reachable from the build
container, so docs were read from their sources on GitHub, and blog posts through search excerpts.
Versions as of November 2026.

## Already covered elsewhere (link, don't repeat)

- Retries multiplying across hops (3 × 3 = 9, 27), "only one hop retries", retry budget defined in
  one sentence: `traffic/proxy-lb-gateway` ("What every extra hop costs").
- Which methods are safe/idempotent, the ambiguous POST timeout, idempotency keys, which status
  codes to retry (429/503 yes, 422/403 no, 502/504 only idempotent): `networking/rest-api-design`.
- 429 + Retry-After, clients synchronising on Retry-After, polite client code: `resilience/rate-limiting`.
- Deadline across attempts, per-try timeout inside the route timeout, the server keeps working
  after the client gives up: `resilience/timeouts`.
- Queueing delay explodes near saturation: `foundations/latency-vs-throughput`.

So this page owns: how much load retries add (the geometric sum), why the system can stay down
after the trigger ends (metastable failure), what backoff does and does not do, jitter variants,
retry budgets (token buckets, ratios), server pushback, hedging, and the real libraries' defaults.

## Key facts, with sources

### gRPC (gRFC A6, "Implemented", last updated 2024-08-23) — github.com/grpc/proposal A6-client-retries.md
- Retries are off unless the service config sets a policy.
- `retryPolicy`: `maxAttempts` (includes the first; values above 5 are treated as 5),
  `initialBackoff`, `maxBackoff`, `backoffMultiplier`, `retryableStatusCodes` (required).
- Backoff: n-th retry waits `min(initialBackoff × multiplier^(n-1), maxBackoff) × random(0.8, 1.2)`.
  ±20% jitter, not full jitter.
- Pushback: server metadata `grpc-retry-pushback-ms`; negative/unparseable = don't retry; valid =
  retry after exactly that delay; resets backoff.
- Throttling per server name: `maxTokens` (0, 1000], `tokenRatio`. Start at maxTokens; failure −1,
  success +tokenRatio; retries blocked when tokens ≤ maxTokens/2. Example: 10 and 0.1.
  Only retryable codes count as failures.
- Transparent retries (do not count toward maxAttempts): RPC never left the client (retried until
  deadline); reached the server library but not the application (REFUSED_STREAM, GOAWAY) retried once.
- Commit point: once response headers arrive, no more retries.
- Hedging: `maxAttempts`, `hedgingDelay`, `nonFatalStatusCodes`; first response wins, others
  cancelled; hedges throttled by the same tokens; a method has retryPolicy or hedgingPolicy, not both.
- The deadline covers all attempts and hedges.

### Envoy (docs on GitHub: docs/root/configuration/http/http_filters/router_filter.rst, api/.../circuit_breaker.proto)
- No retries unless a retry policy or `x-envoy-retry-on` is set; then 1 retry by default.
- Route timeout includes all retries ("to avoid an exponential retry/timeout explosion").
- Fully jittered exponential backoff, base 25 ms: retry N waits in [0, (2^N − 1) × 25 ms): 0–24,
  0–74, 0–174 ms…; cap 10 × base = 250 ms. `rate_limited_retry_back_off` reads Retry-After /
  X-RateLimit-Reset.
- Circuit breaker `max_retries` = 3 concurrent retries per cluster by default. `retry_budget`:
  `budget_percent` 20% of active + pending requests, `min_retry_concurrency` 3.

### Finagle (doc/src/sphinx/Clients.rst)
- Default RetryBudget ≈ 20% of total requests on top of 10 retries per second (for new or
  low-traffic clients). Configurable `ttl` (10 s in example), `minRetriesPerSec`, `percentCanRetry`.

### AWS SDKs (aws-sdk-go-v2 aws/retry/standard.go, jitter_backoff.go; botocore retries/quota.py, standard.py)
- Standard mode: 3 attempts, max backoff 20 s, retryable 500/502/503/504, throttling codes
  (ThrottlingException, TooManyRequestsException, SlowDown…), connection errors.
- Retry quota: 500 tokens; retry costs 5, timeout retry 10; first-try success adds 1; a successful
  retry returns its cost.
- Backoff (current default): full jitter, `random[0,1) × 2^attempt` seconds, base 1 s, cap 20 s.
- 2026 update (opt-in `AWS_NEW_RETRIES_2026=true`; AWS blog May 20, 2026 says default from
  November 2026): base 50 ms for transient errors, 1 s for throttling, cap applied before jitter:
  `b × min(x × 2^i, 20 s)`; retry costs 14 tokens, throttling retry 5. Some per-service overrides
  change (search excerpt: DynamoDB from 9 retries to 4; secondary, not used on the page).
  In aws-sdk-go-v2 main as of Nov 2026, still gated by the env var.
- Adaptive mode: client-side rate limiter that can delay first attempts; AWS calls it experimental.

### Python and Node clients
- requests: `DEFAULT_RETRIES = 0`; `HTTPAdapter` uses `Retry(0, read=False)` unless `max_retries` given.
- urllib3 used directly: `Retry.DEFAULT = Retry(3)`. Backoff off by default (factor 0); sleep =
  `factor × 2^(retries−1)`, first retry immediate, cap `DEFAULT_BACKOFF_MAX = 120` s; jitter is an
  additive `uniform(0, backoff_jitter)`. Default allowed methods: HEAD, GET, PUT, DELETE, OPTIONS,
  TRACE. Honours Retry-After on 413, 429, 503.
- Node `fetch` / `http`: no retries.

### Backoff in open systems — Marc Brooker, "What is backoff for?" (Aug 11, 2022)
- Backoff helps short spikes; with an unbounded population of clients it barely reduces total
  work or retry amplification, because new clients keep arriving and don't know others backed off.
  Backoff works when clients are few and serial (closed system).

### Token buckets vs circuit breakers — Marc Brooker, "Fixing retries with token buckets and circuit breakers" (Feb 28, 2022)
- Simulated N retries, no retries, circuit breaker, token bucket. Circuit breaker gives no extra
  load at high failure rates but trips early, approaching "no retries" at low failure rates.
  Token bucket starting full behaves like N retries for short-lived clients (bucket not drained).

### Metastable failures
- Bronson, Aghayev, Charapko, Zhu, HotOS 2021: stable / vulnerable / metastable states; a trigger
  pushes a vulnerable system into a bad state that a sustaining effect (often retries) keeps it in
  after the trigger is gone; example of a web app retrying DB queries after 1 s.
- Huang et al., OSDI 2022, "Metastable Failures in the Wild": 22 incidents across 11 organisations;
  retry policy is the sustaining effect in more than half; at least 4 of 15 major AWS outages in a
  decade were metastable. Recovery: shed load, add capacity, or reduce amplification.

### Incident
- AWS us-east-1, Dec 7, 2021 (summary Dec 10, 2021, aws.amazon.com/message/12721): automated
  scaling triggered a surge of connections from internal clients; delays caused "even more
  connection attempts and retries", persistent congestion; a latent issue kept the clients from
  backing off adequately.

## Numbers worked out for the page
- Attempts per request with failure probability p, up to N retries: 1 + p + … + p^N.
  p = 0.1, N = 3: 1.111. p = 0.5: 1.875. p = 1: 4.
- Ratio budget r = 0.1 (every request +0.1 token, every retry −1): retries ≤ 10% of requests → ≤ 1.1×.
- gRPC throttle 10 / 0.1: break-even failure rate f where 0.1(1 − f) = f → f ≈ 9.1%.
- AWS quota: 500 / 5 = 100 retries in a burst before the bucket is empty (35 with 14-token cost);
  steady state ~1 retry per 5 successes (old), ~1 per 14 (new).

## Common misconceptions
- "Backoff protects the server." Only from short spikes; amplification is set by the number of
  attempts, not the gaps.
- "Retries are free for reads." They are free for correctness, not for load.
- "Jitter is about fairness." It is about desynchronising clients that failed together.
- "The outage ends when the trigger ends." Metastable: retries keep it down.
- "My code retries 3 times" — plus the SDK's 3, plus the proxy's 1.

## How explainers usually teach it, and what they leave out
- Most posts: retry loop → exponential → add jitter → done, with code. Some cover idempotency.
- Missing: open vs closed systems (why backoff doesn't cut load), the arithmetic of amplification,
  metastability and why the system stays down, budgets as the real brake, library defaults
  stacking, gRPC pushback and the commit point. That is our angle.

## Sources (year)
- gRFC A6: gRPC retry design (living spec, last updated 2024) — github.com/grpc/proposal/blob/master/A6-client-retries.md
- Envoy router filter docs and circuit breaker API (living docs, checked Nov 2026)
- Finagle clients guide, retries (living docs, checked Nov 2026)
- AWS SDKs and tools reference guide: retry behavior (living docs, checked Nov 2026)
- AWS Developer Tools Blog: Announcing updated retry behavior for AWS SDKs and tools (2026)
- aws-sdk-go-v2 `aws/retry` source (checked Nov 2026)
- urllib3 `util/retry.py` and requests `adapters.py` (checked Nov 2026)
- Marc Brooker: What is backoff for? (2022)
- Marc Brooker: Fixing retries with token buckets and circuit breakers (2022)
- Bronson et al.: Metastable failures in distributed systems, HotOS (2021)
- Huang et al.: Metastable failures in the wild, OSDI (2022)
- AWS: Summary of the AWS service event in us-east-1, December 2021 (2021)
- RFC 9110 (2022): idempotent methods, Retry-After

## Fresher read (2026-11-09, rewrite under the November standard)

Rewritten as Part 1 / Part 2. Part 1 follows one running example (an order service calling a stock
server: capacity 100/s, 70/s normal load, 1 s timeout, 3 retries, a 6 s half-speed rollout) in
numbered steps, with a new mental-model diagram (`MentalModel.astro`) and eight building blocks in
four steps: timeout and deadline; attempts, retries and transient failures; safe to repeat
(idempotent, idempotency key); a queue; amplification; exponential backoff; jitter; a retry budget
(token bucket). The old sharp opening question moved to "Going deeper", which now introduces open vs
closed systems in four steps.

Fixed in the fresher read:
- Terms used before being explained: dependency, proxy (502/504), gRPC, HTTP/2 streams,
  `REFUSED_STREAM`/`GOAWAY`, commit point, transparent retries, SDK, throttling, S3, DynamoDB,
  metastable failure / stable / vulnerable / trigger / sustaining effect (now four steps), deploy,
  Envoy, route, route timeout, upstream cluster, cache, urllib3, Polly, Finagle, metadata, p95 and
  tail (now four steps), replica, C-core, service config, `UNAVAILABLE`, brownout, serverless
  functions, process, thread, lock, connection pool, message queue, API gateway, sidecar, database
  driver, us-east-1. "Goodput" was dropped (it was defined but never used).
- Numbers without working: geometric sum now shown as 1,000 requests → 100 → 10 → 1; 99.84% shown as
  0.2 × 0.2 × 0.2 × 0.2; the 26% "wanted" extra; gRPC's 9.1% break-even solved step by step; AWS
  500 ÷ 5 and 500 ÷ 14; Envoy's (2^N − 1) × 25 ms waits; the deadline sum 1,500 + 300 = 1,800 ms;
  the 40% fewer attempts (2,400 − 1,435 = 965; 965 ÷ 2,400); jitter table ranges; 2,000 × 100
  serverless retries; the 300% in the comparison table; the floor (1 ÷ 0.2 = 5 minutes); Check
  yourself 1 worked with counts. Removed an unsourced illustrative average from the p95 example.
- New, checked against the sim model (run headless, seed 42, 60 s): the tipping trigger length
  follows from the queue rule (timeout × capacity ÷ (load − half capacity)): at 70% load,
  100 ÷ 20 = 5 s, and the sim recovers at 4 s and tips at 5 s with backoff + jitter (retry at once
  tips at 4 s); at 80%, 100 ÷ 30 ≈ 3.3 s, sim recovers at 3 s and tips at 4 s; at 50% even 10 s
  heals; no retries heals at every trigger length. Check yourself 4 now asks the 80% case instead
  of repeating Part 1's 2 s vs 6 s arithmetic.

What a student could say after Part 1 alone: "When a call fails because of a short hiccup, trying
again fixes it, but when the server itself is slow, every caller retries at the same moment and the
extra attempts can keep the server overloaded even after it is healthy again. Waiting longer and
random amounts between retries spreads them out and gives the server time, but does not reduce how
many are sent. A retry budget, which lets retries add only a fixed share like 10% to normal traffic,
is what keeps the extra load below what the server can handle."

## Reframe under standing feedback 17 (2026-12-07)

Changes:
- Part 1 now opens with a picture (a help line with one agent, callers who hang up and redial, a
  phone system that keeps abandoned calls) and a mapping table to timeout, retry, wasted work,
  backoff, jitter and budget. Then one fixed setup (stock server, 100/s capacity, 70/s load, 1 s
  timeout, retry at once up to 3 times) run through six scenarios with state tables: a dropped
  connection; a 2 s slowdown that heals; a 6 s slowdown that tips into the retry loop; the same
  slowdown with backoff (same input, two settings: still 280 tries a second); the same with a 10%
  budget (line drains by 23 a second); and 120 callers failing together, fixed wait vs random wait.
  A "one thing beginners often confuse" names "backoff protects the server" and "the outage ends
  when the slowdown ends". Building blocks shortened to the precise versions, pointing back to the
  scenarios instead of repeating them.
- Part 2: neighbours (idempotency keys, circuit breaker, rate limiting, load shedding, hedging)
  moved from "The obvious fix" to a last "Neighbours" section with a one-line way to remember each;
  "The obvious fix" now ends with a map of every piece of a retry policy, in the order taught.
- Backoff: same 1.5 s restart under three settings (at once, 100 ms base, 400 ms base); a real
  urllib3 `Retry(...)` decoded line by line, with a new runnable twin `urllib3_retry.py`.
- Jitter: all five variants mapped first, then taught from none to decorrelated on the same input
  (d = 400 ms), with a spread column, the confusion named, and one line to remember each.
- Retry budget: a jar-of-coupons picture with a mapping table, one setup (size 10, +0.1, −1) and
  three scenarios with state tables (normal, short burst, everything failing); gRPC's count named
  as different from the jar.
- gRPC service config decoded line by line, with `grpc-service-config.json` and `grpc_config.py`
  as its runnable twin. One sentence to remember after each mechanism.

New facts and their sources (all from source code, checked 2026-12-07):
- urllib3 2.8.0 `util/retry.py`: `get_backoff_time` returns 0 for the first retry, then
  `backoff_factor × 2^(consecutive errors − 1)`; `backoff_jitter` adds `random() × backoff_jitter`;
  `DEFAULT_BACKOFF_MAX = 120`; `DEFAULT_ALLOWED_METHODS` = HEAD, GET, PUT, DELETE, OPTIONS, TRACE;
  without `status_forcelist`, a status is retried only with Retry-After on 413/429/503; when
  Retry-After is present, `sleep()` sleeps that long instead of the backoff. Verified by running
  `examples/retries-and-backoff/python/urllib3_retry.py`.
- Polly docs (pollydocs.org, retry strategy, checked 2026-12-07): defaults 3 retries, constant 2 s
  delay, no jitter; with exponential backoff and jitter on, it uses the `DecorrelatedJitterBackoffV2`
  formula. The exact formula is not given on that page, so the page does not state one.

## Fresher read (2026-12-07)

Read top to bottom as a final-year student. Fixed: scenario 3's loop table now says it starts from
the smallest possible line (120); scenario 1 no longer claims the broken first try reached the
server; the budget tables state their order of spending and earning so every row can be checked;
`502`/`504` and "proxy" are explained before the failure table uses them; the jitter variants each
get a plain description before the formula table; the gRPC throttling count is contrasted with the
jar so the reader does not mistake one for the other; the idempotency keys link points to its real
track. Open items: none.

## Reviewer fixes (2026-12-07, second pass)

- Jitter comparison is now like for like: `jitter_storm.py`/`.mjs` and `Jitter.astro` run 40 s, until
  every client has succeeded or used its 6 retries. No jitter: 420/600 succeed, 180 give up, 2,940
  attempts, last success 32.2 s (7 rounds × 60 = 420; waits 0.5, 1, 2, 4, 8, 16 s). ±20%: 600/600,
  1,697 attempts, 4.2 s. Full: 600/600, 1,435 attempts, 2.5 s. Full jitter uses 1,505 fewer, about
  half. The old "965 fewer, 40%" compared an unfinished run with a finished one.
- Part 1 scenarios 3, 4, 5 and the Part 2 tipping point now come from `python/slowdown.py`, a
  deterministic millisecond model of Part 1's setup. Retries start during the slowdown: the line
  reaches 50 (1 s at half speed) after 2.5 s, so slowdowns longer than about 3.5 s start timeouts.
  Retry at once: 3 s heals, 3.6 s heals with 17 retries, 3.8 s and 4 s tip. The old rule "the
  line reaches 100 after 5 s" ignored retries that start in second 3; it is gone.
- The sim (`storm-model.ts`, run headless with Node's type stripping, seed 42, 30 s) agrees: retry at
  once at 70%: 3 s recovers, 4 s tips; backoff + jitter at 70%: 4 s recovers, 5 s tips; at 80%: 3 s
  recovers, 4 s tips for both.
- Scenario 6 from `python/crash.py`: with a fixed 0.1 s wait, 20 retries and 47 new requests give up
  in the first 2 s (longest wait 1.20 s); with random 0 to 1 s waits, nobody does (longest 0.91 s).
- Cut for length and repetition: gRPC transparent retries detail (kept one point), AWS throttling
  code list, the AWS 2026 base in "Listening", Finagle and Polly defaults, gRPC hedging language
  list, the lock and duplicate-work cautions, the trenches note, two interview questions, the gRPC
  throttling check question. AWS SDK numbers now appear once each (quota in budgets, modes and the
  2026 update in "How real systems do it"). Brooker cited once in prose.
- Fresher read repeated on the changed sections; open items: none.
