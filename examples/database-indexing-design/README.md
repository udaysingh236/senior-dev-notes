# Designing database indexes: runnable examples

The code behind the snippets on the
[Designing Database Indexes](https://seniordevnotes.in/databases/database-indexing-design/) page.
The PostgreSQL measurements quoted on that page (composite column order, covering index and the
visibility map, conditions that cannot use an index, the partial index) come from the scripts in
`../database-indexing/postgres/`.

| File | What it shows |
|---|---|
| `python/plan_guard.py` / `js/plan-guard.mjs` | SQLite's plan for "latest 20 orders of a customer" as the index improves: full scan and sort, index plus sort, composite index, covering index. Then a test helper that fails when a plan scans, catching a condition that wraps the column in a function |

## Run

```bash
python python/plan_guard.py
node js/plan-guard.mjs        # Node 22.5+; node:sqlite prints an "experimental" warning
```

Standard library only, nothing to install (`node:sqlite` is built into Node 22.5+). Both print the
same plans; timings vary by machine.

Tested on 2026-12-07 with Python 3.13 (SQLite 3.45) and Node 22.23.
