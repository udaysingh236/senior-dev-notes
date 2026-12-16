# Research: Monolith vs Microservices

Slug `monolith-vs-microservices`, track `foundations`, order 6. Single-topic page
(`template.mdx`): no separate monolith or microservices pages exist or are planned, so this page
teaches both sides, like `tcp-vs-udp`. Researched December 2026.

## Key facts, with sources

- **Google, HotOS 2023** (Ghemawat, Grandl, Petrovic, Whittaker, Patel, Posva, Vahdat, "Towards
  Modern Development of Cloud Applications", https://dl.acm.org/doi/10.1145/3593856.3595909):
  - An internal survey found developers split apps into binaries for four reasons: performance
    (scale parts separately), fault tolerance (a crash stays in one service), abstraction
    boundaries (explicit APIs), flexible rollouts (release at different rates).
  - Five costs: C1 performance (serialising and network), C2 correctness (cites a study where
    about two-thirds of catastrophic failures came from interactions between versions), C3 hard to
    manage (n binaries, n release schedules, end-to-end tests hard), C4 frozen APIs, C5 slower
    development (cross-service changes cannot deploy atomically).
  - Core claim: microservices mix up the logical boundary (how code is written) and the physical
    boundary (how it is deployed). Proposal: write a modular monolith of components, let a runtime
    decide placement, deploy atomically.
  - Evaluation: an 11-microservice demo web shop (gRPC, Kubernetes) ported to Go. At 10,000
    queries/s: baseline 78 cores, median 5.47 ms; prototype with no co-location 28 cores, 2.66 ms;
    all 11 components in one process 9 cores, 0.38 ms. Headline "up to 15× latency, 9× cost".
- **Service Weaver** (the open-source framework from that paper) entered maintenance mode on
  5 December 2024; README says adoption needed rewriting large parts of apps.
  https://github.com/ServiceWeaver/weaver (2024).
- **Shopify, "Under Deconstruction: The State of Shopify's Monolith"** (Philip Müller, Sep 2020,
  https://shopify.engineering/shopify-monolith): over 2.8 million lines of Ruby, 500,000 commits,
  hundreds of developers, since at least 2006; 37 components; before cleanup every component
  depended on over half the others; deliberate about splitting services because it raises
  complexity; split examples: storefront rendering, credit card vaulting.
- **Shopify, "A Packwerk Retrospective"** (Gannon McGibbon, Chris Salzberg, Feb 2024,
  https://shopify.engineering/a-packwerk-retrospective): Packwerk (Sept 2020) statically checks
  constant references across packages; privacy checks removed in 3.0; isolating one package took
  many months; boundaries drawn by name did not match how code runs.
- **Uber, "Introducing Domain-Oriented Microservice Architecture"** (Adam Gluck, July 2020,
  https://www.uber.com/blog/microservice-architecture/): about 2,200 critical microservices;
  finding one root cause meant going through around 50 services across 12 teams; grouped into
  70 domains, in 5 layers, each domain behind a gateway; onboarding time cut 25–50%; half-life of
  a microservice 1.5 years.
- **DoorDash, "Future-proofing"** (Cesare Celozzi, Dec 2020, https://careersatdoordash.com/?p=3124):
  Django monolith became brittle as the business grew; migration to microservices started 2019,
  feature work paused in late 2019; a 2021 follow-up says the data storage was monolithic too.
- **Prime Video monitoring service** (Marcin Kolny, March 2023; original post now redirects;
  reported by InfoQ May 2023, https://www.infoq.com/news/2023/05/prime-ec2-ecs-saves-costs/):
  distributed design with AWS Step Functions orchestrating Lambda functions and S3 holding video
  frames between steps; cost from S3 reads/writes and many state transitions per second of video;
  hit an account limit on state transitions; moved into one process on EC2/ECS passing frames in
  memory; infrastructure cost down over 90%. Critics (Adrian Cockcroft) called it a refactor of one
  service rather than a company-wide return to monoliths.
- **DORA, loosely coupled teams** (https://dora.dev/capabilities/loosely-coupled-teams/, living
  page, checked Dec 2026): architecture that lets teams test and deploy without depending on
  other teams predicts continuous delivery; the architecture style matters less than this.
- **microservices.io, Database per service** (Chris Richardson, living page, checked Dec 2026,
  https://microservices.io/patterns/data/database-per-service.html): data private to a service,
  reachable only via its API; drawbacks: cross-service transactions, cross-database joins,
  running many databases; suggests saga, API composition, CQRS.
- **Azure Architecture Center, microservices style** (living docs, checked Dec 2026,
  https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices):
  lists complexity, network congestion and latency, data integrity, management, versioning,
  skill set as challenges.
- **Conway's law** (Melvin Conway, 1968, kept as history): systems copy the communication
  structure of the organisations that design them.

## Real numbers we use

- Our own run (examples/, Dec 2026, cloud container): three function calls ≈ 0.0002 ms; the same
  three as HTTP calls on one machine ≈ 2.1 ms median in Python (new connection per call),
  ≈ 0.64 ms median in Node (connection reuse). Same machine, so no real wire: production adds more.
- Google HotOS 2023: 5.47 ms vs 0.38 ms median for the same app split vs in one process; 78 vs 9
  cores.
- Failure compounding: 0.99^5 = 0.951, so 5 calls at 99% each succeed together about 95% of the
  time; 0.99^10 ≈ 0.904. (Arithmetic, worked on the page.)

## Misconceptions and confusing points

- "Microservices are for performance/scale." A monolith scales out too: many copies behind a
  load balancer. Splitting usually makes one request slower (Google numbers).
- "Microservice = small." Size is not the point; independent deploy and owned data are.
- "Split the code but keep one database" gives a distributed monolith: all the network cost,
  none of the independence.
- "Monolith = big ball of mud." A monolith can be well modularised (Shopify).
- "Prime Video proves microservices are dead." It was one service's internal design.
- Microservices are mainly an organisational tool: they let many teams deploy without waiting
  on each other (DORA, Conway).

## How popular explainers structure it, and what they leave out

- Typical vendor explainers (Atlassian, AWS, IBM-style pages): a pros/cons table of each style,
  often marketing microservices. They rarely show what a network call costs, never show the lost
  transaction, and rarely mention the modular monolith.
- Interview prep notes: "monolith first, split when team grows", plus a list of patterns (API
  gateway, service discovery, saga). Little on why.
- Our angle: show the mechanism. Turn a function call into a network call and measure it; break a
  transaction in two and watch the money stay taken; compound per-call failure across a chain in
  a sim; and separate the code boundary from the process boundary (modular monolith).

## Sources for Further reading

1. Ghemawat et al., HotOS 2023 paper (2023)
2. Service Weaver README, maintenance mode notice (2024)
3. Shopify: Under Deconstruction (2020)
4. Shopify: A Packwerk Retrospective (2024)
5. Uber: DOMA (2020)
6. DoorDash: Future-proofing (2020)
7. InfoQ: Prime Video switched from serverless to EC2 and ECS (2023)
8. DORA: Loosely coupled teams (living page)
9. microservices.io: Database per service (living page)
10. Azure Architecture Center: Microservices architecture style (living docs)

## Fresher read

Done after writing; list below must be empty before publishing.

Self-read done 2026-12-16 (no separate agent): fixed unexplained terms (threads, pipes, schemas, components, on-call, Rails), unsourced claim on release frequency, missing working for the slow-call share and the 10-a-day figure, byte count (23 not 24), and the opening's use of "transaction" before it was explained. Nothing left open.
