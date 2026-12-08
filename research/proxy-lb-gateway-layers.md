# Research: Layer 4 vs layer 7 load balancing

Slug: `traffic/proxy-lb-gateway-layers` · sub-page of `proxy-lb-gateway` (standing feedback 19),
split out on 2026-12-08. Most facts come from the parent's research (`research/proxy-lb-gateway.md`),
where they were checked in October and November 2026.

## Key facts and sources

- HTTP/2 multiplexes streams on one connection; servers should allow at least 100 concurrent
  streams. RFC 9113 §6.5.2 (2022). https://www.rfc-editor.org/rfc/rfc9113#section-6.5.2
- gRPC clients keep one long-lived connection per address; client-side per-call balancing exists.
  gRPC load-balancing design doc (updated 2021). https://github.com/grpc/grpc/blob/master/doc/load-balancing.md
- Kubernetes Services: kube-proxy picks a backend pod per new connection; headless Services return
  every pod address. https://kubernetes.io/docs/reference/networking/virtual-ips/ (current)
- Envoy least request uses power of two choices; slow start mode for round robin and least request.
  https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers
- nginx: weighted round robin is the default; `least_conn`, `hash`.
  https://nginx.org/en/docs/http/ngx_http_upstream_module.html
- Maglev (NSDI 2016, kept as history): consistent hashing plus connection tracking; one machine
  saturates 10 Gbit/s with small packets.
  https://research.google/pubs/maglev-a-fast-and-reliable-software-network-load-balancer/
- Cloudflare Unimog (2020): XDP layer 4 balancer in every data centre.
  https://blog.cloudflare.com/unimog-cloudflares-edge-load-balancer/
- AWS Network Load Balancer: layer 4, static addresses.
  https://aws.amazon.com/elasticloadbalancing/network-load-balancer/

## Numbers on the page

- Toy setup (Part 1): 3 backends × 100/s, 180/s total; HTTP/1.1 at 3 requests per connection →
  60 connections/s → 20 each → 60 req/s each. Two gRPC connections at 90/s → 90, 90, 0. Over the
  edge: 2 × 120 = 240/s → 20/s excess at A and B → 200 waiting / 2 s after 10 s, 1,200 / 12 s
  after 60 s. Layer 7: 240 ÷ 3 = 80 each.
- Real size (sim and code): 6 backends × 100/s, connections at 60/s each. Output of
  `examples/proxy-lb-gateway-layers` (Python 3.13 and Node 22, identical): A. L4 [60,60,60,60,0,0]
  p95 10 ms, L7 RR 40 each p95 10 ms; B. 8 connections L4 [120,120,60,60,60,60] p95 1,810 ms, L7 RR
  80 each p95 10 ms; C. slow ×3: RR 40 each p95 1,430 ms, least outstanding [24,48,48,40,40,40] p95
  30 ms.
- Sim (seed 42, from the parent research): 8 connections L4 p95 ~1.9 s vs ~32 ms at L7; slow ×3 RR
  p95 ~1.5 s vs ~45 ms least outstanding.
- hash mod 4 → mod 3 over 0–11: 0, 1, 2 stay (3/12). mod 4 → mod 5 over 0–19: 0–3 stay (4/20).

## Misconceptions addressed

- "Layer 7 is better": the unit must be small enough to spread; layer 4 is fine for many short
  connections.
- "Least connections at layer 4 fixes gRPC": no rule can split one connection.
- "Add servers": new servers get only new connections.

## Fresher read (2026-12-08)

Fixed: the mapping table named HTTP/2 and gRPC before they were explained (now plain words with a
pointer to scenario 2); "Asha" carried over from the parent page (now "a shopping app"); "zone"
unexplained in the AWS line (removed); an ALB routing detail without a source on this page
(removed). List is empty.

Three-sentence explanation after Part 1: "A layer 4 balancer picks a server when a connection opens
and sends everything on it there; a layer 7 balancer reads each request and picks a server per
request. Browsers open many short connections, so both spread load, but services on HTTP/2 or gRPC
keep one connection open for hours, so a layer 4 balancer piles each one onto a single server and new
servers sit idle. Choosing per request fixes it, at the cost of decrypting and reading every
request."

## Reviewer round (2026-12-08)

- "Which backend gets the request" cut to a short summary that links to the load balancing page,
  which teaches the picking rules in full: the round robin vs least outstanding table, the power of
  two choices maths, slow start and the matching check-yourself question were removed to avoid
  overlap. The sim and code case C stay as a quick demo; their working (33, 40, 7 a second) is now
  in the sim's bullet.
- "Make clients reconnect" links to the load balancing page's `MaxConnectionAge` passage
  (`/traffic/load-balancing/#gotchas-and-war-stories`).
- Glossed "setup round trips" (HTTP/2 building block), "keep-alive" (obvious fix), and "hash"
  (obvious fix, ECMP) where first used.
