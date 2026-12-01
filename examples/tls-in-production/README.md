# TLS in Production: runnable examples

The code behind every snippet on the [TLS in Production](https://seniordevnotes.in/networking/tls-in-production/)
page. Python 3.11+ and Node 20+, standard library only, nothing to install, no internet needed.
`make-certs.sh` needs the `openssl` command line tool (it ships with Git for Windows, macOS and every
Linux distribution). It is the same script as in `../tls/`, so both folders work on their own.

| File (Python / JavaScript) | What it shows |
|---|---|
| `make-certs.sh` | A private PKI in `./certs`: root CA, intermediate, server certificates, an impostor CA, and two client certificates for mTLS |
| `mtls.py` / `mtls.mjs` | Mutual TLS: the server requires a client certificate, reads the caller's SPIFFE ID and authorizes by it |

The missing-intermediate example that the page refers to is `tls_checks.py` / `tls-checks.mjs` in
`../tls/`.

## Run

```bash
bash make-certs.sh          # once; creates ./certs (git-ignored). Test keys only.

cd python && python mtls.py
cd js && node mtls.mjs
```

## What to expect

The client without a certificate only sees the refusal when it reads, because in TLS 1.3 the client
finishes its side of the handshake before the server checks its certificate. The Python server
drains the client's bytes before closing; without that, Windows turns the close into a TCP reset
and the client sees "connection reset" instead of the TLS alert. The client certificates from
`make-certs.sh` live 1 day, like a mesh's workload certificates, so rerun the script if `mtls`
starts failing. `reports` holds a valid certificate and is still refused `POST /charge`:
authenticated is not authorized.

Tested on 2026-12-01 (see the page for the output). Earlier versions were tested on 2026-10-22 with
Python 3.13.16 and Node 22.22.0 on Linux (OpenSSL 3.0.13).
