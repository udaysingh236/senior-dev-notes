# Research: Designing database indexes

Slug: `databases/database-indexing-design` · single topic, sub-page of `database-indexing`
(standing feedback 19) · split out 2026-12-07.

The content moved from the Database Indexing page, where it was researched on 2026-10-26; the key
facts, sources and measurements are in `research/database-indexing.md`. Every PostgreSQL number on
this page comes from `examples/database-indexing/postgres/expected-output.txt` (PostgreSQL 16.15,
5,000,000-row `orders`, 500,000-row `customers`).

## Angle

Explainers list index types. This page teaches one design question, "which sorted order turns this
query's answer into one short run?", with a 12-entry toy index (3 countries × 4 days) worked by hand
before the real measurements: 96 vs 1,659 vs 19,161 pages for column order; 140 ms vs 8.9 ms vs
138 ms for a covering index as the visibility map is cleared; 4,166 vs 4 pages for a function on the
column.

## Facts added in the split, with sources

- Country distribution in the test data: `1 + (random() * 9)::int` gives the first and last of the
  10 countries half the share of the others, 1/18 each. India (`IN`, first) is 1 in 18 rows:
  24,023 of June's 432,000 (5.6%); about 5,000,000 ÷ 18 ≈ 278,000 rows in all. (setup.sql)
- PostgreSQL allows up to 32 key columns in an index (PostgreSQL docs, Multicolumn Indexes, living).
- MySQL functional key parts (expression indexes) since 8.0.13; MySQL has no partial indexes;
  `Using filesort` in EXPLAIN when a sort is needed. MySQL 8.4 manual, CREATE INDEX (living, checked
  December 2026) https://dev.mysql.com/doc/refman/8.4/en/create-index.html
- SQLite: covering indexes and `EXPLAIN QUERY PLAN` output (`SCAN`, `SEARCH`, `USING COVERING
  INDEX`, `USE TEMP B-TREE FOR ORDER BY`); partial indexes. SQLite docs (living, checked December
  2026) https://www.sqlite.org/queryplanner.html https://www.sqlite.org/partialindex.html
- MySQL index extensions: secondary indexes carry the primary key columns.
  https://dev.mysql.com/doc/refman/8.4/en/index-extensions.html

## Misconceptions addressed

- "Put the most selective column first." The `=` versus range split decides the order.
- "Index Only Scan means the table was not read." Only for all-visible pages; see `Heap Fetches`.
- "An index on (a, b) is an index on a plus an index on b."
- "Low-cardinality columns are useless to index." A partial index on the rare value is small and
  useful.

## Fresher read (2026-12-07)

Read top to bottom as a final-year student who has read the parent page. Found and fixed: the
"one in ten" share for India was wrong for the seeded data (it is 1 in 18) and was corrected in the
obvious-fix section and the selectivity paragraph; cast, collation and operator class each got a
plain sentence before use; SQLite's plan words got a decoding table; the `INCLUDE` statement and the
partial-index statement are decoded part by part.

Open items: none.

### Reviewer fixes (2026-12-07)

Dead ACID link replaced with "coming soon"; "visible to your transaction" glossed before transactions are defined; measured count(*) SQL shown and "index pages only" explained; uneven country shares explained from setup.sql (round(random()*9) gives the first and last of 10 countries half a share: 1 in 18; 432,000 / 18 = 24,000 vs 24,023 measured); picture table fixed (ignoring capitals for lower(), "-kar" for LIKE %); conditions section now four toy scenarios that get harder; expression and partial indexes got a picture and toy setups; obvious fix links to the parent; neighbours moved to Trade-offs; interview uses customer_id. Open items: none.
