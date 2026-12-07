# Timeouts — research notes

Track: resilience · slug: `timeouts` · researched 2026-11-06. Docs read from their sources on GitHub
or the vendor's site; versions as of November 2026.

## Already covered elsewhere (link, don't repeat)

- Timeouts shrinking inward across hops, retries multiplying (3 × 3 = 9), retry budgets, idle
  keep-alive race (ALB 60 s vs Node 5 s): `traffic/proxy-lb-gateway` ("What every extra hop costs").
- A timeout on POST is ambiguous; idempotency keys; 202 + polling for long work: `networking/rest-api-design`.
- A connect with no timeout waits for the OS (Linux `tcp_syn_retries` 6, measured 21–135 s): `foundations/how-the-web-works`.
- Pool acquire timeout shorter than the request deadline; `idle_in_transaction_session_timeout`: `databases/connection-pooling`.

## Key facts, with sources

- **requests**: no timeout by default ("requests do not time out unless a timeout value is set
  explicitly"); `timeout=5` sets connect and read; read = seconds *between bytes* from the server;
  "neither the connect nor read timeouts are wall clock"; connect timeout applies per IP address,
  so IPv4 + IPv6 can double it. Source: psf/requests `docs/user/advanced.rst`, `quickstart.rst`.
- **Python socket**: `settimeout(value)` bounds each blocking socket operation. CPython `Doc/library/socket.rst`.
- **httpx**: timeouts on by default, 5 s of network inactivity (connect, read, write, pool). `docs/advanced/timeouts.md`.
- **Node http client**: `timeout` option = socket timeout; `'timeout'` event "only notifies that the
  socket has been idle. The request must be destroyed manually." `doc/api/http.md`.
- **Node http server**: `headersTimeout` default min(requestTimeout, 60 s) (since 18.14/19.4);
  `requestTimeout` 300 s (since 18.0, was none); `server.timeout` 0; `keepAliveTimeout` 5 s on
  released lines, changing to 65 s in v27 (main branch, PR 62782).
- **fetch in Node (undici)**: `headersTimeout` 300 s, `bodyTimeout` 300 s between body chunks.
  `AbortSignal.timeout(ms)` (Node 17.3/16.14) and `AbortSignal.any` (20.3/18.17). undici `docs/docs/api/Client.md`, Node `globals.md`.
- **Go**: `http.Client.Timeout` includes connection, redirects and reading the body; zero = none;
  `DefaultClient` has none. `Server.ReadHeaderTimeout`, `ReadTimeout`, `WriteTimeout` zero = none. `src/net/http/client.go`, `server.go`.
- **nginx**: `proxy_read_timeout` 60 s "between two successive read operations, not for the
  transmission of the whole response"; `proxy_connect_timeout` 60 s; `client_header_timeout`,
  `client_body_timeout`, `send_timeout` 60 s. nginx.org XML docs.
- **Envoy**: route timeout default 15 s, starts only after the whole request is received;
  `per_try_timeout`; stream idle timeout 5 min; connection idle 1 h. Envoy sets
  `x-envoy-expected-rq-timeout-ms` on upstream requests so the upstream can exit early.
  `docs/root/faq/configuration/timeouts.rst`, router filter docs.
- **gRPC**: no deadline by default (clients can wait "effectively forever"); server cancels the call
  when the deadline passes but the application must stop its own work; propagation automatic in
  Java and Go, explicit in C++; deadline converted to a timeout minus elapsed time to avoid clock
  skew. grpc.io `docs/guides/deadlines.md`.
- **PostgreSQL**: `statement_timeout`, `lock_timeout`, `idle_in_transaction_session_timeout`,
  `idle_session_timeout` (14), `transaction_timeout` (17); all 0 = off by default.
  `client_connection_check_interval` (14) default 0: a query runs on after its client disconnects.
  `doc/src/sgml/config.sgml`.
- **AWS SDKs smart defaults** (as of Nov 2026): connect and TLS timeouts 3,100 ms standard,
  1,100 ms in-region, 3,100 ms cross-region, 30,000 ms mobile. docs.aws.amazon.com sdkref.
- **Cloudflare**: 524 after the default 125 s Proxy Read Timeout; 30 s Proxy Write Timeout;
  Enterprise up to 6,000 s. developers.cloudflare.com error 524.

## Our measurements (examples/timeouts)

- Server sends 20 bytes one per second. Python `urlopen(timeout=3)`: 20 bytes after 20.0 s, no
  error. Node `http.get({timeout: 3000})`: same, no `'timeout'` event. `fetch()` with no options: 20.0 s.
  Total deadline (Python socket timeout set to remaining time before each read; JS
  `AbortSignal.timeout`): failed at 3.0 s.
- Server silent 6 s, Node `http.get({timeout: 3000})` with a logging-only handler: event at 3.0 s,
  answer at 6.0 s.
- Handler needing 2 s, client deadline 0.5 s: ignoring handler finished at 2.0 s for nobody;
  deadline-aware handler stopped after 2 of 10 steps at 0.4 s with 504.
- PostgreSQL 16.15: client killed 1 s into `pg_sleep(8)`: query still active at 2 s, ran to the
  end. With `client_connection_check_interval = 500ms`: gone by 2 s. Cancel request: gone at once.
  `statement_timeout = 1s`: error at 1.0 s. `lock_timeout = 500ms`: error at 0.5 s.

## Incident

- **Canva, 12 Nov 2024** (report Dec 2024): one JS asset fetch took 20 minutes through Cloudflare
  (packet loss up to ~66% on an IPv6 path); 270,000+ requests waited on the same cache stream;
  canary saw no errors "because requests didn't complete"; when the fetch finished, 1.5M req/s
  hit the API gateway (3× peak); gateway tasks OOM-killed; canva.com down 9:08–~10:00 UTC. Action
  items include asset-fetch timeouts and page-load completion as a canary signal.

## Misconceptions

- "timeout=5 means the call takes at most 5 s": read timeouts bound silence between bytes.
- "The client timed out, so the server stopped": the server keeps working unless told.
- "Longer timeouts are safer": they turn a slow dependency into a full worker pool.
- "Set every timeout to the same 30 s": the inner one must be shorter, and the number should come
  from the dependency's latency and the caller's budget.
- A hang produces no error: error-rate alerts and canaries miss it.

## Explainers (what they leave out)

Most posts list "set connect and read timeouts" and stop. Rarely: that read timeouts are per-gap,
the capacity arithmetic of hung calls, deadline propagation with remaining time, and that a
timeout does not cancel server or database work. That is our angle, with measurements.

## Sources (with year)

requests docs (living), CPython socket docs (living), httpx docs (living), Node.js http and globals
docs (living), undici docs (living), Go net/http source docs (living), nginx docs (living), Envoy
timeouts FAQ and router docs (living), gRPC deadlines guide (living), PostgreSQL config docs
(living), AWS SDK smart configuration defaults (living), Cloudflare error 524 docs (living), Canva
incident report (2024).

## Fresher read (2026-11-09, rewrite under the November standard)

Page rewritten fresher-first: a new opening question (a payment service that ignores 5 in 100 calls
takes checkout down), Part 1 with one running example (Orders, 20 workers, 200 req/s, 48 ms per
healthy call; no limit vs 2 s vs 300 ms vs 100 ms, every number worked out in words), a new
mental-model diagram (`MentalModel.astro`), five building blocks (worker and worker pool; how many
workers a load keeps busy, i.e. Little's law; a timeout; a deadline; percentiles p99/p99.9), and
the old opening question (3 s timeout, 20 s call) moved to "Going deeper". The defaults table moved
after the terms it needs; the Canva incident moved to Gotchas with CDN, canary and API gateway
explained.

What the fresher read found and fixed:
- Undefined before use: worker, pool, queue, thread, process, async server, dependency, TCP
  connection, handshake, packet, TLS and encryption keys, socket, blocking operation, byte, chunk,
  proxy, undici, gRPC, AWS SDK, cloud region, abort signal, hop, NTP and clock skew, monotonic vs
  wall clock, handler, transaction, lock, `pg_sleep`, `psql`, cancel request, `SET LOCAL`, role,
  schema migration, keep-alive, load balancer, cache, background job, CDN, canary, API gateway,
  WebSocket, `select`, `pg_stat_activity`, Go's `context.Context`. Each now has at least a plain
  sentence before it is used; the building blocks and the monotonic clock get the four steps.
- Numbers without working: 9.6 / 9.1 workers, 10 hung calls a second, 29.1 and 12.1 workers, the
  pool's 417 req/s ceiling, 125× (5,000 ÷ 40), 20 s (20 × 1 s), the clock-skew 2.5 s, the monotonic
  example, 1,700 / 1,600 / 1,200 ms in the step-through, 1.5 s of wasted work, 0.4 s and the 0.1 s
  left, the pool check (average hold 0.0606 s → 330 req/s; 0.1456 s → 137 req/s), 3 × 2 = 6 s,
  6,000 s = 100 min, the Linux SYN resends at 1 s and 3 s, and every check-yourself answer.
- Check-yourself 3 said B "needs 500 ms for most calls" from a p99; reworded the question to an
  average so the answer follows. Step-through: the charge took 400 ms (matches its p99) instead of
  an unexplained 500 ms.
- "wall clock" was used in two senses; the requests-docs sense is now "real time that passes".

A student's three sentences after Part 1: Every request holds one of a server's few workers until
it finishes, and waiting for another service counts, so calls that never answer quietly use up all
the workers and the whole service stops. A timeout is a limit on that waiting: set it a little above
how long healthy calls take at the slow end (their p99.9), because too long lets a few stuck calls
take every worker and too short fails calls that would have worked. Most "timeout" settings only
limit one silence, so use a deadline for the whole call and pass the time left to the next service,
because giving up does not stop the work on the other side.

## Reframe (2026-12-07, standing feedback 17)

Added facts and measurements:
- **nginx** (docs checked December 2026): `proxy_connect_timeout` 60 s, "a timeout for establishing
  a connection with a proxied server"; `proxy_send_timeout` 60 s, set between two successive write
  operations; `proxy_read_timeout` 60 s, between two successive reads. https://nginx.org/en/docs/http/ngx_http_proxy_module.html
- **requests** `timeout=(connect, read)` tuple; a single number sets both (requests docs, already
  cited). Measured with requests 2.34.2 (`examples/timeouts/python/requests_timeouts.py`):
  `timeout=(1.05, 3)` raised `ReadTimeout` at 3.0 s against a server silent for 6 s, and returned
  20 bytes after 20.0 s with no error against the one-byte-a-second server.
- **Node** `http.get` with `{ timeout: 3000 }` and a handler that calls `req.destroy()`
  (`examples/timeouts/js/http-get-timeout.mjs`): failed at 3.0 s against the silent server, 20.0 s
  with no error against the trickling one.
- Sim model of healthy call times (log-normal, median 40 ms, sigma 0.6): share above 100 ms is
  about 6.3% (ln 2.5 ÷ 0.6 ≈ 1.53 standard deviations); share above 300 ms about 0.04%
  (ln 7.5 ÷ 0.6 ≈ 3.36). Used in Part 1 scenario 5, labelled as the page's model.

What changed: Part 1 now opens with a picture (bank clerks phoning head office) and a mapping
table; one small setup (20 workers, 200 orders/s, 48 ms) with five scenarios that change one thing
each, each with a state table; "workers busy" worked from a tiny example before it is used; a
"beginners often confuse" aside; the WorkerTime bar chart moved into Part 1 as the side-by-side.
Part 2: each mechanism opens with a picture and mapping table (phone call waits, relay race for
deadlines, restaurant kitchen for cancellation, slow talker at the counter for Slowloris); a map
of every kind of timeout before teaching them; one call step by step; three failures, one at a
time; a trickle state table of the read clock against the total clock; `requests` and Node
`http.get` settings decoded line by line with runnable twins; an nginx block decoded; a weighted
average refresher before the pool check; absolute vs relative deadline run side by side; one
sentence to remember per mechanism and for the page.

## Fresher read (2026-12-07)

Read top to bottom as a final-year student. Found and fixed: "workers busy" used before any small
example (now a 1-order and 4-order warm-up); "steady state" jargon in scenario 3 (rephrased);
11 stuck workers at 1.1 s without working (now 10 × 1.1); "one every 12 seconds" without working
(now 1 ÷ 0.08 = 12.5); "worker-seconds" in a Part 1 caption before it was defined (defined in the
sentence before the figure); "cancel request" bold in a table before its meaning (meaning added in
the cell); weighted average used without a refresher (refresher added); Envoy defaults shown as
"—" without a source (column removed, sourced defaults kept in the cells).

Open items: none.
