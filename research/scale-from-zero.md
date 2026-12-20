# Research: Scaling from zero to millions of users

Slug `scale-from-zero`, track `foundations`, order 7. Single-topic page (`template.mdx`).
Researched December 2026.

The page is a map: the order in which a web app usually grows, and the one rule behind the order
(find the part that runs out first, fix only that, measure again). Most stops on the way have their
own page (load balancing, caching, replication, connection pooling, message queues, and the planned
stateless-vs-stateful, cdn-and-edge-caching, partitioning-and-sharding, autoscaling, failover).
This page links to them and says in a few lines what each gives the growing app. It owns: the
bottleneck rule, vertical vs horizontal scaling, single points of failure and the availability
maths, why horizontal scaling needs stateless servers, read scaling vs write scaling, and the order.

## Key facts, with sources

- **Figma, "The growing pains of database architecture"** (Tim Liang, 4 Apr 2023,
  https://www.figma.com/blog/how-figma-scaled-to-multiple-databases/):
  - In 2020: one large Amazon RDS Postgres database; peak CPU "upwards of 65%".
  - Database traffic grows about 3x a year.
  - First fixes, in order: bigger machine (r5.12xlarge to r5.24xlarge), several read replicas,
    new databases for new features, PgBouncer as a connection pooler because connections were
    "in the thousands".
  - Replicas did not fix it all: writes were a large share of load, and some reads could not
    tolerate replication lag.
  - Then vertical partitioning: groups of related tables moved to their own databases; each move
    about 30 s of partial impact (~2% of requests dropped). Last one Oct 2022 moved 50 tables.
    Largest partition CPU afterwards around 10%.
- **Figma, "How Figma's databases team lived to tell the scale"** (Sammy Steele, 14 Mar 2024,
  https://www.figma.com/blog/how-figmas-databases-team-lived-to-tell-the-scale/):
  - 2020: single Postgres on AWS's largest physical instance. Stack grew almost 100x since 2020.
  - End of 2022: caching, read replicas, a dozen vertically partitioned databases.
  - Limits: some tables several TB and billions of rows; vacuum hurt reliability; highest-write
    tables would exceed RDS max IOPS. Vertical partitioning cannot split one table.
  - Built horizontal sharding on Postgres; about nine months to shard the first table.
- **Notion, "Herding elephants: lessons learned from sharding Postgres at Notion"** (Garrett
  Fidalgo, 6 Oct 2021, https://www.notion.com/blog/sharding-postgres-at-notion):
  - Single Postgres "monolith" until 2021; CPU spikes paged on-call; VACUUM stalled; transaction
    ID wraparound a threat.
  - Shard key: workspace ID, so every block of a workspace lives on one shard.
  - 480 logical shards (schemas) on 32 physical databases, 15 per database. Planning limits:
    500 GB per table, 10 TB per physical database.
  - Double writes, backfill (~3 days), dark-read verification, then 5 minutes of planned downtime.
- **Notion, "The Great Re-shard"** (17 Jul 2023, https://www.notion.com/blog/the-great-re-shard):
  - Late 2022: some shards above 90% CPU at peak, IOPS near limits, PgBouncer connection limits.
  - 32 machines to 96; each machine from 15 logical shards to 5. Peak CPU and IOPS ~20% after.
  - ~100 PgBouncer instances × 6 connections per shard = 600 connections per shard; fixed by
    splitting PgBouncer into 4 groups. Cutover: about a second of "saving" spinner at worst.
  - Because logical shards were planned in advance, re-sharding moved whole schemas; no data
    re-keying.
- **AWS EC2 U7i** (https://aws.amazon.com/ec2/instance-types/u7i/, checked Dec 2026; AWS what's
  new posts Oct–Dec 2025): high-memory instances up to 1,920 vCPUs and 32 TiB memory; 24 TB size
  has 896 vCPUs. Shows the ceiling of vertical scaling exists, and is very high, and very
  expensive. As of December 2026.
- **PostgreSQL docs, max_connections** (current docs, PostgreSQL 19, checked Dec 2026,
  https://www.postgresql.org/docs/current/runtime-config-connection.html): default "typically 100";
  resources such as shared memory sized from it.
- **AWS RDS read replicas** (current docs, https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.html):
  replication to read replicas is asynchronous; RDS for MySQL allows up to 15 read replicas per
  source. Multi-AZ standby is synchronous and does not serve reads.
- **AWS ALB sticky sessions** (current docs, https://docs.aws.amazon.com/elasticloadbalancing/latest/application/sticky-sessions.html):
  binds a user's session to one target via a cookie; warns of unequal load when targets are added;
  if the target fails the session moves to a healthy one (in-memory session data is lost).
- **AWS ALB health checks** (current docs, https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html):
  defaults interval 30 s, timeout 5 s, healthy threshold 5, unhealthy threshold 2. So a dead
  server keeps getting traffic for up to about 2 × 30 = 60 s with defaults.
- **Redis benchmarks** (current docs, https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/benchmarks/):
  example SET ~180,000 req/s, p50 ~0.14 ms, 50 clients, no pipelining. One cache node handles
  far more simple reads than one SQL database.
- **RFC 9111 HTTP Caching** (2022, https://www.rfc-editor.org/rfc/rfc9111): Cache-Control
  max-age, shared caches (CDNs) may store responses marked public; standard in force.
- **Slack, "Slack's outage on January 4th, 2021"** (Laura Nolan, 1 Feb 2021,
  https://slack.engineering/slacks-outage-on-january-4th-2021/): first workday after holidays,
  quiet-to-busy overnight with cold client caches; AWS Transit Gateway dropped packets; web tier
  autoscaling (CPU and worker-thread utilisation) first scaled down because waiting threads used
  little CPU, then tried to add 1,200 servers in 14 minutes; the provisioning service itself
  broke (open-files limit, AWS quota); ~7:00–10:40 PST.
- **GitHub availability report, November 2021** (Scott Sanders, 1 Dec 2021,
  https://github.blog/news-insights/company-news/github-availability-report-november-2021/):
  read replicas crashed during a schema migration; crashed replicas pushed load onto healthy
  ones, which then crashed; not enough replicas for production reads; 2 h 50 min; writes healthy.
- **GitHub availability report, April 2024** (https://github.blog/2024/04/18/github-availability-report-april-2024/):
  an unbounded query overloaded a primary; fixed by scaling up and moving the query to replicas.

## Real numbers used on the page

- Illustrative running example (labelled illustrative): a recipe app; 20 ms of CPU per request,
  so one core does 1,000 ÷ 20 = 50 req/s and a 4-core server 200 req/s; plan to run at about 70%
  so about 140 req/s per server (latency-vs-throughput page: waiting grows fast past ~70–80%).
- 100,000 daily users × 20 requests = 2,000,000 a day ÷ 86,400 ≈ 23 req/s average; peak factor
  3 → about 70 req/s (back-of-the-envelope page method).
- 1 million daily users → about 230 avg, about 700 peak → 700 ÷ 140 = 5 app servers.
- 10 million daily users → about 2,300 avg, about 7,000 peak → 50 app servers.
- Availability: one server 99.5% → down 0.5% of the time = 0.005 × 8,760 h ≈ 44 h a year. Two
  independent copies: both down 0.005 × 0.005 = 0.000025 → 99.9975%. Parts in a chain multiply:
  99.9% × 99.9% × 99.9% ≈ 99.7%.
- Cache: hit ratio 90% means 1 in 10 reads reaches the database (caching page: the miss ratio
  sets the database load).
- Connection budget: 10 app servers × pool of 20 = 200 > default 100 max_connections.

## Common misconceptions

- "Scaling means adding servers." The first moves are usually measuring and a bigger machine.
- "Horizontal is always better than vertical." A bigger machine is no code change; Figma and
  Notion ran one Postgres for years.
- "Adding app servers makes the app faster." It raises how many requests at once it can handle;
  one request is not faster, and the database behind them gets more load.
- "Read replicas scale the database." They scale reads only; every write still goes to one primary.
- "Microservices are a scaling step." Scaling a monolith horizontally works (monolith page).
- "Two servers means twice as reliable." Only if nothing they share is a single point of failure.
- "Autoscaling solves traffic spikes." Slack 2021: scaling has its own limits and lag.

## How popular explainers structure it, and what they leave out

- The classic interview-book chapter (and the many summaries of it): a fixed list of stages
  (single server, DB split, LB, replication, cache, CDN, stateless, data centres, queue, logging,
  sharding). Leaves out: why that order, how to tell which part is the bottleneck, the numbers
  that trigger each move, and what each move costs.
- ByteByteGo-style diagrams: the end architecture as one picture. Leaves out: that most apps
  never need the last half.
- Cloud-provider "well architected" guides: lists of best practices. Leaves out the reasoning
  from one bottleneck to the next.
- Our angle: the loop (measure, fix the narrowest part, measure again), with one app's numbers at
  every stage, a sim where the bottleneck visibly moves, and the cost of every move.

## Sources (for Further reading)

Specs and official docs:
- PostgreSQL 19 docs, Connections and authentication (2026, current)
- AWS RDS read replicas docs (current, checked Dec 2026)
- AWS ALB sticky sessions and health checks docs (current, checked Dec 2026)
- AWS EC2 U7i instance page (current, checked Dec 2026)
- Redis benchmarks docs (current, checked Dec 2026)
- RFC 9111 HTTP Caching (2022)

Engineering blogs:
- Figma, The growing pains of database architecture (2023)
- Figma, How Figma's databases team lived to tell the scale (2024)
- Notion, Herding elephants (2021)
- Notion, The Great Re-shard (2023)
- Slack, Slack's outage on January 4th 2021 (2021)
- GitHub availability report, November 2021 (2021)

## Fresher read

Done 2026-12-20 on the built page, top to bottom. Items found and fixed:

- "throughput" used without a definition in the bottleneck block: defined.
- Scaling up/out example used 800 of capacity for a 700 need, against the 70% rule: reworded.
- "virtual cores" and "32 TiB" unexplained: defined, compared with a 16 GB laptop.
- "Redis", "median", "index", "transaction", "schema change", "a lock": each explained or
  reworded on first use.
- "Amazon's largest instance" contradicted "a machine twice as big" (Figma): claim narrowed to
  what both Figma posts support.
- Code section pointed at "the table above" (the wrong table): fixed.
- Banned words "easy" and "just" removed.
- Diagrams: overlapping labels in figures 1, 3 and 4 fixed after screenshots at 360 px.

List now empty. Part 1 alone answers: an app grows by fixing the full part, cheap moves first,
reads leave the database through caches and replicas, writes need sharding.
