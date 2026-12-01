# DNSSEC and big DNS answers: runnable examples

The code behind every snippet on the [DNSSEC and Big DNS Answers](https://seniordevnotes.in/networking/dns-dnssec/)
page. Python 3.11+ and Node 20+, standard library only, nothing to install, works offline.

| File (Python / JavaScript) | What it shows |
|---|---|
| `check_ds.py` / `check-ds.mjs` | Checks the real root key KSK-2024 against its DS digest from IANA's trust anchor file (RFC 4034, section 5.1.4), computes its key tag, and shows a one-bit change failing the check |
| `big_answers.py` / `big-answers.mjs` | Asks the toy name server for a small and a large answer; the large one comes back truncated over UDP (TC=1) and is fetched again over TCP |

`big_answers` reuses `dnswire` and the toy authoritative server from `../dns/` (it adds that folder
to its import path), so keep both folders side by side. Port 8053 must be free.

## Run

```bash
cd python
python check_ds.py
python big_answers.py

cd ../js
node check-ds.mjs
node big-answers.mjs
```

## Expected output

```text
key: 260 bytes, key tag 38696
published DS : 683D2D0ACB8C9B712A1948B27F741219298D0A450D612C483AF444A4C0FB2B16
computed     : 683D2D0ACB8C9B712A1948B27F741219298D0A450D612C483AF444A4C0FB2B16  -> match: key trusted
one bit off  : 0CABE29BE1A8E8BE1FB57E88A82A7246C3CF5E012C502B1D5746B4D774D2DDC8  -> MISMATCH: key rejected

A api.shop.example.test.
  UDP answer: 76 bytes, 1 records
TXT big.shop.example.test.
  UDP reply: 39 bytes, TC=1, 0 records (header and question only)
  TCP answer: 2835 bytes, 12 records
```

Tested on 2026-12-01 with Python 3.13.18 and Node 22.23.5 on Linux.
