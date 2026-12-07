# External connection poolers: runnable examples

The configuration and experiments behind the
[External Connection Poolers](https://seniordevnotes.in/databases/connection-pooling-external-poolers/) page.

| File | What it shows |
|---|---|
| `pgbouncer.ini` | The PgBouncer configuration decoded line by line on the page |
| `modes.sh` | Starts a throwaway PostgreSQL and a PgBouncer using `pgbouncer.ini`, then: the same 10 clients through session and transaction mode on 4 server connections; `SET` and an advisory lock leaking between clients in transaction mode, and the transaction-scoped forms that do not; prepared statements with tracking off and on |
| `expected-output.txt` | Our run, the source of the numbers on the page |

The throughput comparison on the page (512 clients direct and through PgBouncer, and 8 clients
through PgBouncer) comes from sections 4a and 4b of
[`../connection-pooling/postgres/run.sh`](../connection-pooling/postgres/run.sh), which measures the
direct runs on the same database in the same session.

## Run

```bash
./modes.sh        # about 30 seconds; run as a normal user, not root
```

Needs `initdb`, `pg_ctl`, `psql`, `createdb` and `pgbench` from PostgreSQL 16 or later (set `PG_BIN`
if they are not on your `PATH`) and PgBouncer 1.21 or later. It uses ports 5499 and 6432.

Tested on 2026-12-07 with PostgreSQL 16 and PgBouncer 1.22.0 on Linux, 4 vCPUs.
