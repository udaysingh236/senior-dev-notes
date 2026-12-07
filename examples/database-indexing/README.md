# Database indexing: runnable examples

The code behind the snippets and numbers on the
[Database Indexing](https://seniordevnotes.in/databases/database-indexing/) page and its sub-page,
[Designing Database Indexes](https://seniordevnotes.in/databases/database-indexing-design/). The
SQLite plan guard used on the sub-page lives in `../database-indexing-design/`.

| File | What it shows |
|---|---|
| `python/pages_touched.py` / `js/pages-touched.mjs` | The share of table pages a query touches when its rows are spread at random, and the selectivity at which an uncorrelated index scan stops beating a full scan |
| `postgres/run.sh` | Starts a throwaway PostgreSQL on port 5499, builds a 5,000,000-row table, runs every measurement quoted on both pages, then stops it |
| `postgres/setup.sql`, `experiments.sql`, `write_cost.sh` | The data, the measurements (point lookup, selectivity sweep, composite column order, covering index and the visibility map, conditions that cannot use an index, partial index) and the write cost of extra indexes |
| `postgres/explain_decoded.sql` | The `EXPLAIN (ANALYZE, BUFFERS)` outputs decoded line by line on the page: the full scan, the index scan and the bitmap scan |
| `postgres/expected-output.txt`, `postgres/explain-decoded-output.txt` | Our runs, the source of the numbers on the pages |

## Run

```bash
python python/pages_touched.py
node js/pages-touched.mjs
cd postgres && ./run.sh       # about 6 minutes; run as a normal user, not root
```

Python 3.11+ and Node 20+, standard library only, nothing to install. The Postgres run needs
`initdb`, `pg_ctl` and `psql` from PostgreSQL 16 or later; set `PG_BIN` if they are not on your
`PATH`. `run.sh` overwrites `explain-decoded-output.txt` with your own run. Each Python/JavaScript
pair prints the same output. Page counts in the Postgres output are the same on every run (the data
is seeded); times depend on the machine.

Tested on 2026-10-26 with PostgreSQL 16.15 on Linux, 4 vCPUs, warm cache. `explain_decoded.sql`
was added and run on 2026-12-07 with the same PostgreSQL version, and the Python and JavaScript
files were re-run that day with Python 3.13 and Node 22.23.
