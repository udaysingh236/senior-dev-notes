# REST API responses: runnable examples

The code behind the snippets on the
[REST API Responses](https://seniordevnotes.in/networking/rest-api-design-responses/) page.
Python 3.11+ and Node 22+, standard library only, nothing to install, no network.

| File | What it shows |
|---|---|
| `python/responses_demo.py` / `js/responses-demo.mjs` | A client deciding its next action from the status code and the Problem Details `type`; a strict and a tolerant decoder reading an order with a new status value; offset and cursor pagination while orders are added and deleted between pages |

## Run

```bash
python python/responses_demo.py
node js/responses-demo.mjs
```

Both print the same lines.

Tested on 2026-12-01 with Python 3.13 and Node 22.23 on Linux.
