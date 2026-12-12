# Inspiration review: `liquidslr/system-design-notes` (December 2026)

Reviewed by request of Uday on 2026-12-12. This file is the memory of that review: what the
repo is, what we learned from it, which topics it added to `CURRICULUM.md`, and what to rework.
Not published.

## What the repo is

- A public GitHub repo of short chapter notes (about 500 to 1,800 words each, 28 chapters)
  following the *System Design Interview* books (Vol 1 and Vol 2, 2nd ed.) by Alex Xu.
- Each chapter is a condensed summary with images: a requirements list, a high-level design and a
  few deep-dive bullets. It has no licence file and is a derivative of a copyrighted book.
- **We do not copy from it** (style guide 21, `CLAUDE.md` rule 5). We took only the topic list and the
  four-step flow. Every future page is rebuilt from primary sources.

## The flow it uses, and what we adopted

Every "Design X" chapter runs: (1) understand the problem and fix the scope, (2) propose a
high-level design, (3) deep dive on the hard parts, (4) wrap up (bottlenecks, failures, scaling).
Adopted as style guide point 20 for all "Design X" case studies. Where our pages differ, on purpose:

| Their notes | Our pages |
|---|---|
| Bullet summary, assumes the reader knows the building blocks | Part 1 from zero, then Part 2 (style guide 2, 17) |
| One chapter per design, building blocks explained inside it | Building blocks get their own topic pages; case studies link to them |
| Numbers stated | Numbers worked out step by step (style guide 13) |
| No runnable code | Every snippet has a twin in `examples/` that was run |

## Their 28 chapters against our curriculum

| Chapter | Our page | Status after this review |
|---|---|---|
| 1 Scale from zero to millions | `scale-from-zero`, `stateless-vs-stateful`, plus scaling, replication, caching, CDN, queues pages | added |
| 2 Back-of-the-envelope | `back-of-the-envelope-estimation` | published |
| 3 Interview framework | `system-design-framework` | added |
| 4 Rate limiter | `rate-limiting`, `rate-limiting-algorithms`, `rate-limiter-service` | published and planned |
| 5 Consistent hashing | `consistent-hashing` | planned |
| 6 Key-value store | `key-value-store` plus `quorums`, `gossip-protocols`, `logical-clocks`, `merkle-trees`, `hinted-handoff`, `failure-detection`, `b-trees-vs-lsm-trees`, `bloom-filters`, `cap-and-pacelc` | added |
| 7 Unique ID generator | `unique-id-generation` | planned |
| 8 URL shortener | `url-shortener` | planned |
| 9 Web crawler | `web-crawler` | planned |
| 10 Notification system | `notification-system`, `push-notifications` | planned and added |
| 11 News feed | `news-feed`, `fan-out` | planned and added |
| 12 Chat system | `chat-system`, `websockets`, `long-polling`, `failure-detection` | planned and added |
| 13 Search autocomplete | `search-autocomplete`, `tries-and-prefix-search`, `inverted-indexes` | added |
| 14 YouTube | `video-platform`, `video-streaming`, `cdn-and-edge-caching`, `resumable-uploads` | added |
| 15 Google Drive | `file-sync`, `resumable-uploads`, `object-storage-and-erasure-coding` | added |
| 16 Proximity service | `proximity-service`, `geospatial-indexing` | added |
| 17 Nearby friends | `nearby-friends` | added |
| 18 Google Maps | `maps-service`, `geospatial-indexing` | added |
| 19 Distributed message queue | `message-queues` (published), `log-based-messaging`, `delivery-semantics`, `distributed-message-queue` | published, planned and added |
| 20 Metrics monitoring and alerting | `metrics-and-monitoring`, `alerting`, `time-series-databases`, `metrics-monitoring-system` | planned and added |
| 21 Ad click aggregation | `ad-click-aggregation`, `stream-processing`, `approximate-counting` | added |
| 22 Hotel reservation | Covered by the two IRCTC pages; kept as an Inbox idea | Inbox |
| 23 Distributed email service | `email-service` | added |
| 24 S3-like object storage | `object-storage`, `object-storage-and-erasure-coding` | added |
| 25 Gaming leaderboard | `gaming-leaderboard`, `sorted-sets-and-leaderboards` | added |
| 26 Payment system | `payment-system`, `ledgers-and-reconciliation`, `idempotency-keys` | planned and added |
| 27 Digital wallet | `digital-wallet`, `cqrs-and-event-sourcing`, `ledgers-and-reconciliation` | added |
| 28 Stock exchange | `stock-exchange` | added |

34 rows were added to `CURRICULUM.md`, all `planned`: 3 foundations, 3 networking, 6 databases,
2 caching, 3 distributed systems, 2 messaging and 15 case studies.

## Gaps found in pages we already published (to rework)

Checked by searching the built text of each page against the matching chapter:

- **Back-of-the-envelope estimation:** no section on availability and "nines" (what 99.9% and
  99.99% mean in minutes a year). Add it with the working shown.
- **Rate limiting:** no section on where the rules live (a config store with a local cache, how a
  change reaches every limiter) or on how to watch a limiter (how many requests it rejects, and
  whether the rules are too strict or too loose).
- **Message queues:** partitions, consumer groups and offsets are not covered; they belong to
  `log-based-messaging` and `delivery-semantics` (planned), not to this page. No rework.

## Order to write next (parts first, then designs)

1. Foundations: `system-design-framework`, `scale-from-zero`, `stateless-vs-stateful`.
2. Building blocks the designs need: `consistent-hashing`, `quorums`, `gossip-protocols`,
   `unique-id-generation`, `fan-out`, `geospatial-indexing`, `tries-and-prefix-search`.
3. Then the designs: `url-shortener`, `key-value-store`, `news-feed`, `chat-system`,
   `search-autocomplete`, `proximity-service`, and the rest.
