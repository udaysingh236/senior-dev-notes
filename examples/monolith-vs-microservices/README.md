# Monolith vs microservices: runnable examples

The code behind the snippets on the
[Monolith vs Microservices](https://seniordevnotes.in/foundations/monolith-vs-microservices/) page.

| File | What it shows |
|---|---|
| `python/call_cost.py`, `js/call-cost.mjs` | One "place order" (menu price, create order, charge) run two ways: as three function calls in one process, and as three JSON-over-HTTP calls to three small services on the same machine. Prints the median and 99th-percentile time of each |
| `python/partial_failure.py`, `js/partial-failure.mjs` | The order fails to save after the payment was taken. In the monolith one SQLite transaction undoes the charge; with two services and two databases the money is kept for an order that does not exist, until a refund step undoes it |
| `python/boundary.py`, `js/boundary.mjs` | Orders code that talks to payments only through one interface. The same code runs with payments in-process, over HTTP, and over HTTP with a payments service that takes 2 s, where a 0.5 s timeout turns the hang into "payment pending" |

## Run

```bash
cd python && python3 call_cost.py && python3 partial_failure.py && python3 boundary.py
cd js && node call-cost.mjs && node --no-warnings partial-failure.mjs && node boundary.mjs
```

Python 3.11+ or Node 22.5+ (`partial-failure.mjs` uses the built-in `node:sqlite`; Node 22
prints an experimental warning without `--no-warnings`). Nothing to install. The services run on
`127.0.0.1` on free ports.

## Expected output

Timings depend on your machine; the ratios are what matter. A run on a cloud container,
December 2026:

```text
# call_cost.py (Python opens a new connection per call)
design               median         p99
monolith          0.0002 ms   0.0003 ms
microservices     2.1052 ms   4.7024 ms
microservices median is 12,383 times the monolith's

# call-cost.mjs (Node's fetch reuses connections)
monolith          0.0002 ms   0.0013 ms
microservices     0.6445 ms   3.8606 ms
microservices median is 3,621 times the monolith's
```

```text
# partial_failure.py / partial-failure.mjs
monolith, all good            money kept ₹120, orders saved 1
monolith, orders fails        money kept ₹0, orders saved 0
microservices, all good       money kept ₹120, orders saved 1
microservices, orders fails   money kept ₹120, orders saved 0
  ... with a refund step      money kept ₹0, orders saved 0
```

```text
# boundary.py / boundary.mjs
in-process                 0.00 ms   order 101 paid with pay-101
over HTTP, healthy         6.92 ms   order 102 paid with pay-102
over HTTP, takes 2 s     500.89 ms   order 103 saved as 'payment pending'
```

The first HTTP call in `boundary` includes opening a connection, so it is slower than the
medians above.
