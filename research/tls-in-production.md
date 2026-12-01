# Research notes: TLS in Production

Track: `networking` · Slug: `tls-in-production` · Order: 4 · Post #: new · Split from `tls` on
2026-12-01 (standing feedback 19). Sources and facts were researched for `tls` (see
`research/tls.md`, sections "Certificates, chains, trust stores", "Lifetimes and automation",
"mTLS and service meshes", "Where TLS terminates" and the 2026-10-22 rewrite notes); they are not
repeated here. New material for this page is below.

## New facts and sources (WebFetch, 2026-12-01)

- certbot, "Where are my certificates?"
  (https://eff-certbot.readthedocs.io/en/stable/using.html#where-are-my-certificates):
  `/etc/letsencrypt/live/<domain>/` holds `privkey.pem`, `fullchain.pem` (server certificate then
  intermediates), `cert.pem` (server certificate alone), `chain.pem` (intermediates). nginx's
  `ssl_certificate` should use `fullchain.pem`.
- nginx proxy module (https://nginx.org/en/docs/http/ngx_http_proxy_module.html): defaults
  `proxy_ssl_verify off`, `proxy_ssl_server_name off`; `proxy_ssl_trusted_certificate` has no
  default and names the CA file used to verify the upstream.
- nginx SSL module: `ssl_certificate` file has the primary certificate first, then intermediates.

## Page structure

Part 1: a certificate's working life, with a passport picture and mapping table; one bank
certificate over 47 days in seven steps; new `Lifecycle` diagram; building blocks: what is inside
a certificate (field table), a chain, domain validation and ACME, revocation.

Part 2: the obvious fix (long certificates and a calendar reminder) against 398 vs 47 days side by
side; chain building (missing intermediate across four clients, nginx `fullchain.pem` decoded,
cross-signing); revocation (map of seven ways, taught oldest to newest, the same leak against
three kinds of client, one line to remember each); lifetimes (one setup and four renewal scenarios
with days of outage worked out, then the RenewalSim); mTLS (office-badge picture and mapping table,
the four weaknesses mapped to the picture's rows); where TLS ends (map, figure, table, one line to
remember each, nginx re-encrypt config with `proxy_ssl_verify` decoded).

Moved from `tls`: Chain, Lifetimes and Termination diagrams; RenewalSim and its model; the mTLS
example (now `examples/tls-in-production/`, with its own copy of `make-certs.sh`). Re-run on
2026-12-01: Python and Node output identical to the page.

Renewal scenarios, worked: 47-day certificate renewed at day 31 (47 × 2 ÷ 3 ≈ 31) with 16 days
left; alert at 14 days left = day 33; 3-day fix = day 36, 11 days to spare; no alert = expired
days 47 to 50 (3 days); 6-day certificate renewed at day 4 with 2 days left, fix lands day 7,
1 day expired.

## Sources (with years)

RFC 8555 (ACME, standard in force); CA/B Forum SC-081v3 (2025); Let's Encrypt 64-day certificates
(2026), ending OCSP (2024), certificate lifetimes (2026), DST Root CA X3 expiration (2021); Mozilla
CRLite (2025) and intermediate preloading (2020); Langley, revocation (2014, kept as history);
certbot docs and nginx docs (read 2026-12); Istio security and Envoy headers (2026); Cloudflare SSL
modes (2026); AWS EC2 data protection (2026); GAO-18-559 Equifax (2018, kept as history); InfoQ on
the Azure outage (2013, kept as history); MUSCULAR (2013, kept as history).

## Fresher read (2026-12-01)

Read top to bottom as a final-year student who has read the `tls` page. Fixed while writing: every
term from the parent (CA, trust store, SNI, flight, CertificateVerify) is used only as the parent
defined it; new terms (leaf, chain, AIA, wildcard, ACME, challenge, revoke, CRL, OCSP, soft-fail,
stapling, Must-Staple, ARI, pinning, workload, sidecar, SPIFFE, pod, termination, edge) each get a
plain sentence before use; every renewal number shows its working; one banned word removed.
Open items: none.

### Reviewer fixes (2026-12-01, second commit)

Mesh paragraph slowed down: SPIFFE ID shape (trust domain plus a path the issuer chooses),
Kubernetes, pod, namespace and service account each get a line, and the shorter IDs in the example
are explained. Domain-validated (DV) defined in the building blocks. "Few sites used either" names
stapling and Must-Staple. Check yourself Q2 now uses day numbers, like the scenario table (alert by
day 42; 14-days-left alert on day 33, fix day 38, 9 days spare; 6-day certificate fix lands day 9).
Q1 replaced with a revocation question. "Eight chores a year" and "human response time" each kept
once or twice. Chain building opens with a letters-of-introduction picture and mapping table.
Open items: none.
