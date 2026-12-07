# Research: External connection poolers

Slug: `databases/connection-pooling-external-poolers` · single topic, sub-page of
`connection-pooling` (standing feedback 19) · split out on 2026-12-07.

Sources and measurements for the moved material are in `research/connection-pooling.md`
(PgBouncer config and changelog, RDS Proxy pinning, Supavisor, Figma PGKeeper, Inngest October
2026, our PgBouncer 1.22 runs). New for this page:

## New measurements (`examples/connection-pooling-external-poolers/modes.sh`, 2026-12-07)

PostgreSQL 16, PgBouncer 1.22.0, 4 vCPUs.

- Same input, two modes: 10 clients × 3 transactions (`BEGIN; SELECT 1; END;` then 200 ms idle),
  4 server connections. Session mode: 1,823 ms. Transaction mode: 614 ms. Matches the model of 3
  rounds of about 600 ms against one round.
- Session state, pool of 1, transaction mode: A's `SET statement_timeout = 50` seen by B (backend
  1513), B's `pg_sleep(0.1)` cancelled; `pg_advisory_lock(42)` held after C disconnected;
  `SET LOCAL` + `pg_advisory_xact_lock` leave nothing for D (timeout 0, no advisory locks).
  The script runs `RESET ALL` and unlocks by hand before D, else A's setting is still there.
- `pgbench -M prepared`, 16 clients, 5 s: `max_prepared_statements = 0` → `prepared statement
  "P_0" already exists`; `= 200` → 35,493 tps.

## Facts checked for the new sections

- PgBouncer config docs (https://www.pgbouncer.org/config.html, living): defaults `pool_mode`
  session, `default_pool_size` 20, `max_client_conn` 100, `query_wait_timeout` 120 s (client is
  disconnected when it expires), `server_lifetime` 3600, `server_idle_timeout` 600,
  `server_reset_query` DISCARD ALL used in session mode only, `max_db_connections`, `so_reuseport`
  (each process keeps its own pools), per-database `pool_mode` and `pool_size` overrides in
  `[databases]` (used by modes.sh). Pools are per database/user pair.
- PgBouncer features page (https://www.pgbouncer.org/features.html, living): statement mode
  disallows multi-statement transactions; transaction mode does not support session-level SET,
  LISTEN, session advisory locks, SQL PREPARE, WITH HOLD cursors; temp tables only with ON COMMIT DROP.
- PostgreSQL advisory locks, session and transaction level
  (https://www.postgresql.org/docs/current/explicit-locking.html#ADVISORY-LOCKS, living).
- Supavisor 2023: 1,000,000 client connections to 400 Postgres connections on a 64-vCPU instance.

## How it was taught (standing feedback 17)

Picture: meeting rooms and a front desk (room all day = session mode, one room per meeting =
transaction mode, one per sentence = statement mode, whiteboard and locked cupboard = SET and
advisory lock left for the next person), with a mapping table and where it breaks. One setup
(10 clients, 4 server connections, 3 × 1 ms transactions with 200 ms idle), four scenarios with state
tables, and the same input through both modes measured side by side. Map of the three modes first,
taught session → transaction → statement. Neighbours (app pool, load balancer, pooler) with one
line each. A real pgbouncer.ini decoded line by line. One sentence to remember.

No sim: the modes are shown with state tables, the PoolModes figure and a measured run; a sim would
replay the same timeline (standing feedback 16).

## Fresher read (2026-12-07)

Stumbles found and fixed: the opening's "about 8 busy" did not say why 8 (now: with 4 cores);
"about half a percent" now shows 3 ÷ 603 = 0.005; the paragraph on why the median got worse was
vague about the direct case (now 512 ÷ 2,370 = 0.216 s average, spread from 93 ms to 1.7 s); p50
and p99 are defined in a sentence before the table that uses them, since the reader may come from
the parent's Part 1 only; Supavisor's database described as 64 virtual CPUs, as the source says.

Open items: none.

## Reviewer fixes (2026-12-07)

Plain wording for transaction-scoped forms; driver-created prepared statements glossed before use;
why the CPU-only query gained nothing through the pooler (no locks, cores already full); Figma's
~100 connections tied to its much larger machines (core count not published in the source); ORM,
wire protocol, LISTEN/NOTIFY and `max_db_connections` explained in the body; neighbours (app pool,
TCP load balancer) moved to the end of "How it works"; "a pooler does not make the database faster"
kept twice; 512-vs-8 numbers removed from Part 1, the "If you stop here" tip and trade-offs.
Open items: none.
