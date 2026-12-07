-- The EXPLAIN (ANALYZE, BUFFERS) output decoded line by line on the Database Indexing page.
-- Run after setup.sql (run.sh does both). Plans and page counts are the same on every run;
-- times vary. Parallel query is off so each plan runs on one core, as in experiments.sql.
\pset pager off
set max_parallel_workers_per_gather = 0;
set jit = off;

\echo '== A. customer_id = 31337, no index on customer_id'
explain (analyze, buffers) select * from orders where customer_id = 31337;

create index orders_customer_idx on orders (customer_id);
analyze orders;

\echo '== B. the same query with the index (run twice; the second, warm run is shown on the page)'
explain (analyze, buffers, costs off, summary off) select * from orders where customer_id = 31337;
explain (analyze, buffers) select * from orders where customer_id = 31337;

\echo '== C. 1% of customers: the planner picks a bitmap scan'
explain (analyze, buffers) select * from orders where customer_id <= 5000;

drop index orders_customer_idx;
