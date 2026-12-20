# Scaling from zero to millions of users: runnable examples

The code behind the snippets and numbers on the
[Scaling From Zero to Millions of Users](https://seniordevnotes.in/foundations/scale-from-zero/) page.

| File | What it shows |
|---|---|
| `python/sessions.py`, `js/sessions.mjs` | Asha logs in and clicks five more times behind a load balancer that takes turns across three app servers. Sessions kept in each server's memory bounce 4 of 6 clicks to the login page; a shared store and a signed (HMAC) cookie bounce none. Also checks that a changed or expired signed cookie is refused |
| `python/capacity.py`, `js/capacity.mjs` | The recipe app's numbers at every stop: peak requests a second, app servers needed, database load, the cache's effect on the database at stop 4, and the uptime maths for copies and chains |
| `python/shard_moves.py`, `js/shard-moves.mjs` | Over a million user ids, how many change machine when a sharded database grows from 4 to 5 machines: 80% with "id modulo machines", 20% with 480 logical shards and a shard-to-machine table |

## Run

```bash
cd python && python3 sessions.py && python3 capacity.py && python3 shard_moves.py
cd js && node sessions.mjs && node capacity.mjs && node shard-moves.mjs
```

Python 3.11+ or Node 20+. Standard library only, nothing to install, no network.

## Expected output

A run in December 2026 (the output is the same on every machine):

```text
# sessions.py / sessions.mjs (first lines of each case)
sessions in each server's memory: 4 of 6 clicks bounced to the login page
sessions in a shared store: 0 of 6 clicks bounced to the login page
signed cookie, no store: 0 of 6 clicks bounced to the login page
signed cookie checks:
    genuine, in time  -> asha
    user changed      -> None      (null in JavaScript)
    after expiry      -> None      (null in JavaScript)
```

```text
# capacity.py / capacity.mjs
       users  peak req/s  app servers (4-core)   db load
      10,000           7                     1       1%
     300,000         208                     2      30%
   1,000,000         694                     5      99%
   3,000,000       2,083                    15     298%
  40,000,000      27,778                   199    3968%

stop 1, app and database on one 4-core machine: 117 req/s planned
stop 4, cache answers 80%: 378 reads + 210 writes = 588 req/s on the database
stop 4, cache answers 90%: 189 reads + 210 writes = 399 req/s on the database
stop 4, cache answers 95%: 95 reads + 210 writes = 305 req/s on the database

one server down 44 h/yr; a pair down 13 min/yr
chain LB x app pair x one DB = 99.3980%, down 53 h/yr
chain LB x app pair x DB pair = 99.8950%, down 9 h/yr
```

"db load" is the share of one 4-core database's planned capacity (700 requests a second) with
no cache; past 100% is where the page adds a cache, replicas and finally shards. The page rounds
the peaks to 210, 700, 2,100 and 28,000, and at stop 2 uses one 8-core app server instead of two
4-core ones.

```text
# shard_moves.py / shard-moves.mjs
user 1,234,567: modulo 4 -> machine 3, modulo 5 -> machine 2; logical shard 7
modulo by machine count: 80% of users move
480 logical shards     : 20% of users move
```
