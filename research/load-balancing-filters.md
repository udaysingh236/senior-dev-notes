# Research: Load balancer filters (subsets, zones, ejection)

Slug: `traffic/load-balancing-filters` · single topic · sub-page of `traffic/load-balancing`,
split from it on 2026-12-01 (style guide, standing feedback 19). The facts were researched for the
parent page in October 2026 (see `research/load-balancing.md`) and rechecked where noted.

## Angle

Every filter that narrows the pool (ejection, zone preference, subsetting) moves load onto the
backends that remain, and each needs a guard: a cap, panic mode, spillover by share, an even and
stable subset method.

## Key facts

- Envoy outlier detection defaults (checked December 2026): consecutive_5xx 5; interval 10 s
  ("ejection analysis sweeps", new ejections and returns); base_ejection_time 30 s multiplied by the
  number of ejections; max_ejection_time 300 s (or base, if larger); max_ejection_percent 10%, at
  least one host. https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/cluster/v3/outlier_detection.proto
- Envoy panic threshold 50% default (healthy_panic_threshold).
  https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/panic_threshold
- Envoy zone-aware routing, `min_cluster_size` 6.
  https://www.envoyproxy.io/docs/envoy/latest/api-v3/extensions/load_balancing_policies/common/v3/common.proto
- nginx `max_fails` (default 1) within `fail_timeout` (default 10 s) marks a server unavailable for
  `fail_timeout`; no cap described. https://nginx.org/en/docs/http/ngx_http_upstream_module.html
- AWS: NLB cross-zone off by default, ALB on; inter-AZ transfer billed per GB each direction.
  https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html
  https://aws.amazon.com/blogs/networking-and-content-delivery/optimizing-data-transfer-costs-when-using-aws-network-load-balancer
- Kubernetes KEP-4444 (2024): `trafficDistribution: PreferClose`, overload caveat.
  https://www.kubernetes.dev/resources/keps/4444/
- Google subsetting (ACM Queue 2022): deterministic subsetting default for over a decade, churn on
  backend changes, replaced by Rocksteady. https://queue.acm.org/detail.cfm?id=3570937

## Numbers

- Toy pool: 10 backends × 100 req/s, 800 req/s (80%). Eject 1 → 89%; 2 → 100%; 3 → 114%, then
  133%, 160%, 200%… Line growth at 114%: about 14 req/s per backend, 10 ms each, so 140 ms of extra
  wait per second, past a 250 ms timeout in about 1.8 s. (Arithmetic on the page.)
- Cap and panic results ("about one in three fails" with a 10% cap, "about half succeed" with panic
  at 50%) come from the EjectSim model (eject-model.ts), as described in its "What to watch for".
- Zones: 2 vs 8 backends, stay local → 25% vs 6.25% each (4×). Envoy example 3 vs 7: keep 60% of
  zone A local, spill 20 points; 10% per backend vs 16.7% staying local.
- Subsets (examples/load-balancing-filters/subsets): 300 × 300, k = 10; deterministic 10–10 clients,
  2,821 of 3,000 connections move on one removal; rendezvous 2–20, 14 move.

## Misconceptions

- "Ejecting bad hosts is always safe": it moves their load; without a cap it cascades.
- "Health checks should test dependencies": a shared dependency fails every check at once.
- "Prefer the local zone": only in proportion to local capacity.
- "Consecutive-5xx ejection catches slow backends": it does not; slow successes are the picking
  rule's job.

## Sources (year)

Envoy docs (living, checked October and December 2026); nginx docs (living, December 2026); AWS ELB
docs and networking blog (living, October 2026); KEP-4444 (2024); Google subsetting, ACM Queue (2022).

## Fresher read (2026-12-01)

Read top to bottom as a final-year student. Fixed: the Pipeline figure's terms (discovery, subset,
"k") are now explained in the sentence after it; the cascade table says why the rows for 3 and 1
backends are left out; the zone building block's example is marked illustrative and shows its
working (5 × 2 ms); "Add zone preference only with spillover" reworded. Every number shows its
working (utilisation per row, 140 ms per second, panic shares, zone shares, 94% churn).

Open items: none.

## Reviewer fixes (2026-12-07)

- Re-measured the EjectSim model headless (node --experimental-strip-types on a copy of
  eject-model.ts, seed 42 plus seeds 1, 2, 3, 7; bad deploy at 10 s, measured 12–30 s). Success
  during the deploy: no guard about 2% (1–2% after it ends), cap 10% about 65%, panic 50% about
  59%. Share of requests sent to the broken hosts: 35% with the cap (even share 2/9 ≈ 22%), 40% with
  panic (even share 30%), because fast failures leave them with nothing in flight. Results within
  two points across seeds. EjectSim's caption updated from "about half" to "about 60%".
- Cascade table now has every row 7 → 0 with its working; round-size change worked out (299 ÷ 10 →
  29 slices, client 29 moves from round 0 to round 1, and the shuffle of 299 backends differs).
- Envoy defaults listed once in a decoded settings table (outlier detection, healthy_panic_threshold,
  zone_aware_lb_config.min_cluster_size); other sections refer to it. AWS and Kubernetes appear only
  in the zones section; the database health-check story only in "The obvious fix"; neighbours moved
  to Trade-offs; the building-block Panic mode section folded into Part 1 and Part 2.
