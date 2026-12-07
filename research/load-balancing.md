# Research: Load balancing

Slug: `traffic/load-balancing` · single topic · researched 2026-10-26.
Page fetches were unavailable; facts checked through search results quoting the sources. Every
source is 2020 or later, or living documentation checked in October 2026. The herd effect and the
power-of-two-choices sampling probability are demonstrated with our own simulation and arithmetic
(examples/load-balancing) instead of citing the original 1990s–2000s papers. The smooth weighted
round robin rule is described from nginx's current behaviour and reproduced in our own code.

## Angle

The comparison page (`traffic/proxy-lb-gateway`) already covers L4 vs L7, a summary of round
robin / least outstanding / P2C / hashing, slow start, active and passive health checks, draining,
Maglev, ECMP, anycast. This page goes into the decision itself and the thing explainers skip: each
balancer instance decides with a partial or stale view. Stale shared tables herd; own in-flight
counts go to zero behind many sidecars (Little's law); latency memory (peak EWMA) and probing
(Prequal) recover the information. Then the filters around the choice: subsetting, zones, outlier
ejection, panic mode, each of which concentrates load.

## Key facts

- Envoy load balancers: weighted round robin and least request use earliest-deadline scheduling
  for weights; least request with equal weights samples `choice_count` (default 2) hosts and picks
  the fewest active requests; with unequal weights, effective weight =
  weight / (active + 1)^active_request_bias, bias default 1.0.
  https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers
- Envoy outlier detection defaults: consecutive_5xx 5, interval 10 s, base_ejection_time 30 s
  (multiplied by number of ejections), max_ejection_percent 10% (at least one host).
  https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/cluster/v3/outlier_detection.proto
- Envoy panic threshold default 50%: below it, ignore health and use all hosts.
  https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/panic_threshold
- Envoy zone-aware routing: `min_cluster_size` default 6.
  https://www.envoyproxy.io/docs/envoy/latest/api-v3/extensions/load_balancing_policies/common/v3/common.proto
- Linkerd balances with EWMA over P2C; counts 429 / RESOURCE_EXHAUSTED as success by default, so
  fast rate-limited endpoints attract more traffic; rate-limit-aware "load biaser" substitutes a
  penalty latency (Retry-After / grpc-retry-pushback-ms refine it). Linkerd 2.20, June 2026.
  https://linkerd.io/docs/reference/load-balancing/
  https://linkerd.io/docs/tasks/rate-limit-aware-load-balancing/
  https://linkerd.io/2026/06/23/announcing-linkerd-2.20/
- Prequal (Wydrowski, Kleinberg, Rumble, Archer; NSDI 2024): balances on requests-in-flight and
  latency, not CPU; asynchronous reusable probes; power of d choices; hot-cold lexicographic rule
  (cold = RIF below a quantile threshold; lowest latency among cold, else lowest RIF). Ran on
  YouTube for over two years; reduced tail latency, errors, resource use.
  https://www.usenix.org/conference/nsdi24/presentation/wydrowski
- Google subsetting (Ward, Wankadia, Guliani; ACM Queue Dec 2022, CACM 2023): deterministic
  subsetting was the default for over a decade; balances connections per backend but causes high
  connection churn on backend changes; Rocksteady replaces it, using a ring and "lots".
  https://queue.acm.org/detail.cfm?id=3570937
- Dropbox Robinhood (Oct 2024): one PID controller per node targets average utilisation; output
  adjusts endpoint weights, normalised across the service.
  https://dropbox.tech/infrastructure/robinhood-in-house-load-balancing-service
- AWS: NLB cross-zone load balancing off by default; ALB always on (can be turned off per target
  group since late 2022); inter-AZ data transfer billed per GB each direction.
  https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html
  https://aws.amazon.com/blogs/networking-and-content-delivery/optimizing-data-transfer-costs-when-using-aws-network-load-balancer
- Kubernetes KEP-4444 (2024): Service `trafficDistribution: PreferClose`; warns endpoints in the
  preferred zone can be overloaded. https://www.kubernetes.dev/resources/keps/4444/
- grpc-go keepalive: server MaxConnectionAge, default infinite, ±10% jitter, GOAWAY; plus
  MaxConnectionAgeGrace. https://pkg.go.dev/google.golang.org/grpc/keepalive

## Numbers (from our own code, examples/load-balancing)

- 8 backends, one 3× slower, 70% load (513 req/s). One balancer, p99: least on live table 78 ms,
  P2C live 121 ms; table 20 ms old: 173 vs 150; 100 ms: 552 vs 233; 500 ms: 3.3 s vs 665 ms.
- Own-count P2C p99: 121 ms with 1 balancer, 986 ms with 50. Peak EWMA: 98 ms and 390 ms;
  slow backend share 3.7% / 5.3% (fair share 4.5%).
- P2C with 8 backends: a given backend is in the sampled pair with probability 25%.
- Subsets, 300 × 300, k = 10: deterministic 10–10 clients per backend, 2,821 of 3,000 connections
  move when one backend is removed; rendezvous 2–20, 14 move.
- Full mesh 300 × 300 with checks every 5 s: 18,000 checks/s, 60 per backend; k = 10: 2 per backend.

## Misconceptions

- "Least loaded is always best": only with live data; on a stale shared table it herds.
- "Least request works the same everywhere": it depends on how much traffic each balancer sees.
- "Ejecting bad hosts is always safe": it moves their load to the rest; without a cap it cascades.
- "Prefer the local zone": only in proportion to local capacity.
- "Scale out fixes hot backends": not for clients holding long-lived connections.

## How explainers usually structure it

Most list algorithms (round robin, weighted, least connections, IP hash) with one-line pros and
cons and stop. They rarely mention that real deployments have many balancer instances, the herd
effect on stale data, subsetting, or that ejection and locality concentrate load. That is our angle.

## Sources (year)

Prequal NSDI 2024; Google subsetting ACM Queue 2022; Dropbox 2024; Linkerd docs (living) and 2.20
announcement 2026; Envoy docs (living); AWS ELB docs (living); AWS networking blog (living); KEP-4444
(2024); grpc-go docs (living).

## Fresher read (2026-11-07, rewrite under the November standard)

Rewrote the page with Part 1 "Understand it" (one running example: eight backends, one 3× slower,
513 req/s, every p99 from `examples/load-balancing`) and a new `MentalModel.astro`. Building
blocks: a load balancer, backends and the pool; requests in flight; utilisation and the line;
percentiles (p50, p99, tail); the four signals a balancer can see; many balancers (proxy tier,
sidecars, service mesh, client libraries). The old opening question now opens Part 2.

Fixed in the fresher read:

- Terms used before being explained, now introduced in place: in flight, utilisation, p99 and tail,
  sidecar and service mesh, gRPC, herd effect, P2C ("sampled"), Little's law and "queueing", EWMA and
  α, Peak EWMA's decay (e explained as "37% after one quiet second"), RPC, probe, RIF, full mesh,
  TLS handshake, health check, hash function, "32-bit", rendezvous hashing, seed, rolling deploy,
  churn, region and zone, NLB/ALB, balancer node, DNS, spillover, Kubernetes Service, outlier
  ejection, cascade, panic mode, timeout, noisy neighbour, garbage-collection pause, cold cache,
  slow start, processor core, Envoy's bias exponent, PID controller, HTTP/2, GOAWAY, load shedding,
  affinity, network hop.
- Numbers without an origin: 256 requests per refresh (513 × 0.5), 1,850 waiting (60 × 30.9),
  31 a second (64.2 − 33.3), the 4.5% fair share (33 of 733), 50,000 req/s marked as a larger
  example, the 25% P2C chance worked step by step.
- Corrected "a fifth of a request in flight": the example program shows a median of 23 ms with 50
  balancers, but the mean is higher (78 ms under own-count P2C, computed from the same program), so
  the page now says "less than one request in flight" and shows 0.2 to 0.8 spread over 8 backends.
- Figures: Pipeline moved from the start of the mechanisms to "Choosing between them", after every
  stage it shows (discovery, ejection, panic, zone, subset) has been explained. EjectSim now has a
  sentence saying the sim calls backends "hosts". Every figure has a sentence before it saying what
  to look at.
- Code snippets unchanged (checked line by line against the example files); added a "read it like
  this" paragraph after each.

What a student can say after Part 1 alone: "A load balancer picks a backend for every request, and
the goal is that no request waits in a line it could have avoided; taking turns fails because a slow
backend gets the same share and falls behind. Sending to the backend with the fewest requests in
progress works with one balancer, but real systems have many balancer copies, and a shared table is
always old (everyone rushes to the same backend) while each copy's own counts are almost all zero.
Comparing two random backends stops the rush, remembering how fast each backend answered fills in
the thin counts, and broken backends are left out, but never too many at once."

## Reframe (2026-12-01, standing feedback 17-19)

Split: subsetting, zones, outlier ejection and panic mode moved to a sub-page,
`traffic/load-balancing-filters` (research in `research/load-balancing-filters.md`), with the
Pipeline, Zones and Subsets diagrams, the EjectSim and the subsets example. This page keeps Part 1
and the picking rules.

Changes on this page:

- Picture first: the supermarket checkouts open Part 1, with a mapping table (shopper = request,
  checkout = backend, pointer = balancer, screen = shared table, several entrances = many balancers).
- One small setup with harder scenarios and state tables: a toy pool of three backends (A and B
  2 s per request, C 2, 3 or 6 s), one request a second. Round robin: equal (nothing happens), C at
  3 s (the edge, 100% busy), C at 6 s (line grows half a request every 3 s, request 60 answered after
  63 s). Then "fewest held" on the same input: C gets 9 of 60, slowest answer 6 s. Every table is
  printed by `examples/load-balancing/{python/tiny.py,js/tiny.mjs}` (identical output).
- Then the real-size 8-backend example, the many-balancers catch and the two tricks.
- Part 2 opens the mechanisms with a map of all six picking rules, ordered from known to clever,
  then decodes an nginx `upstream` block line by line.
- Same input, two settings: blocks vs smooth weighted order; minimum vs P2C at four table ages;
  1 vs 50 balancers; plain EWMA vs peak EWMA on one 40 ms sample and three 10 ms samples; own-count
  P2C vs peak EWMA.
- "One thing beginners often confuse" asides: balanced is not equal counts; fewest held now is not
  fewest sent; a weight is a share, not a limit; P2C is not random picking.
- P2C now its own section with the four steps, separate from the herd.
- "To remember" line at the end of each mechanism, a one-line-per-rule list in "Choosing between
  them", and one sentence to remember in the recap.

New facts and sources:

- nginx upstream module (living docs, checked December 2026,
  https://nginx.org/en/docs/http/ngx_http_upstream_module.html): default is weighted round robin;
  `least_conn` = fewest active connections taking weights into account, ties tried in turn by
  weighted round robin; `random [two [method]]` since 1.15.1, `two` picks two at random then
  `least_conn` by default; `weight` default 1; `max_fails` default 1, `fail_timeout` default 10 s
  (window and unavailable period); `zone` keeps run-time state shared between worker processes.
- Envoy outlier detection: `max_ejection_time` default 300 s (or base time if larger), checked
  December 2026.

Numbers on the page from our code: toy pool (tiny), 8-backend fleet (fleet, unchanged), weights
(weighted, unchanged).

## Fresher read (2026-12-01)

Read the whole page top to bottom as a final-year student. Fixed: "holding" defined before the first
table and linked to "in flight" in the building blocks; the 11 requests C holds after a minute now
shows its working (20 periods × half a request + 1); the 63 s answer time worked step by step; the
toy's Little's law check worked (156 s ÷ 60 = 2.6 s); "with own counts 986 ms" now says it already
uses the first trick; the claim that smooth order "never sends a more than two in a row" was wrong
across cycles and was replaced; the picking-rule map names peak EWMA in plain words; utilisation
example says "under round robin"; the pointer "keeps count" instead of "looks", since it cannot see
lines.

Open items: none.

## Reviewer fixes (2026-12-07)

Tie-break rule in the toy table stated and every tie traced; Part 1 no longer points forward for the
986 ms number; Prequal's "load" explained; Dropbox's PID "error" defined; Envoy deadline scheduling
worked in three steps; sub-page terms glossed and linked; neighbouring ideas moved to Trade-offs;
headline p99 numbers kept in Part 1, one Part 2 table (minimum vs P2C by table age) and the recap;
one-line-per-rule list merged into the recap.
