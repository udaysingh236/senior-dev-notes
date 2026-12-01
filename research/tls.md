# Research notes: TLS and encryption in transit

Track: `networking` · Slug: `tls` · Order: 3 · Post #: 49, 51 · Researched: 2026-10-18

Notes for understanding, not for pasting. Quotes kept under 15 words.

Already covered elsewhere on the site, so link instead of retelling:

- `how-the-web-works`: a 5-step TLS 1.3 handshake step-through (ClientHello, ServerHello, cert +
  Finished, check cert, Finished + GET), SNI, ECH (RFC 9849), CA/B Forum lifetime schedule,
  Let's Encrypt 90-day / 6-day / 45-day plan, HSTS and preload, RoundTripSim (TLS 1.2 vs 1.3 vs
  QUIC), DST Root CA X3 expiry (30 Sep 2021), wrong device clock, wildcard rules, PQ key agreement
  29% → 52% of Cloudflare human traffic during 2025, RFC 9846 (July 2026) as current TLS 1.3 text.
- `tcp-vs-udp`: TCP is not secure, checksums are not integrity, QUIC always uses TLS 1.3, setup
  round trips table (TCP + TLS 1.3 = 2 RTT, TLS 1.2 = 3).
- `dns`: CAA records, DoT/DoH, DNSSEC vs DoH.

So this page goes deeper: the three properties and the primitives behind them, why each naive
construction fails, certificates and chains, the handshake in detail, resumption and 0-RTT,
versions and attacks, mTLS, where TLS terminates inside a system, and operating certificates.

## Key facts, with sources

### Specs and versions

- RFC 9846, TLS 1.3 (July 2026, Rescorla). Obsoletes RFC 8446 (TLS 1.3), RFC 5246 (TLS 1.2),
  RFC 5077, 6961, 7627, 8422; adds requirements for TLS 1.2 implementations (Appendix D).
  Full handshake order: ClientHello → ServerHello → EncryptedExtensions → [CertificateRequest] →
  Certificate → CertificateVerify → Finished; client [Certificate, CertificateVerify] Finished.
  Everything after ServerHello encrypted. https://www.rfc-editor.org/rfc/rfc9846.html
- Record layer: plaintext chunks ≤ 2^14 = 16,384 bytes; AEAD expansion ≤ 255 bytes; ciphertext
  cap 2^14 + 256. Ticket lifetime max 604,800 s (7 days). (RFC 9846 §5.1, §5.2, §4.7.1)
- HelloRetryRequest: when the ClientHello lacks an acceptable key share; costs an extra round trip.
- Downgrade protection: a TLS 1.3 server negotiating ≤ 1.2 puts a sentinel in the last 8 bytes
  of ServerHello.random; client aborts if it sees it unexpectedly.
- 0-RTT: "no guarantees of non-replay between connections" (RFC 9846). No forward secrecy for
  early data. Server-side anti-replay in §8 (single-use tickets, ClientHello recording,
  freshness window).
- TLS 1.3 cipher suites (5): TLS_AES_128_GCM_SHA256, TLS_AES_256_GCM_SHA384,
  TLS_CHACHA20_POLY1305_SHA256, TLS_AES_128_CCM_SHA256, TLS_AES_128_CCM_8_SHA256. The suite names
  only the AEAD + hash; key exchange and signature are negotiated separately (supported_groups,
  key_share, signature_algorithms).
- RFC 8996 (March 2021, BCP 195): TLS 1.0, 1.1 (and DTLS 1.0) moved to Historic. Reasons: SHA-1
  in handshake and signatures, no AEAD, old suites (3DES), attack surface.
  https://www.rfc-editor.org/rfc/rfc8996.html
- TLS 1.3 pretends to be TLS 1.2 on the wire (legacy_version 0x0303, real version in the
  supported_versions extension, dummy ChangeCipherSpec, session_id echo) because middleboxes broke
  on unknown versions. Cloudflare 2017: about 3% of connections failed with early TLS 1.3 drafts,
  mostly non-compliant middleboxes. https://blog.cloudflare.com/why-tls-1-3-isnt-in-browsers-yet/
  Illustrated walk-through of the bytes: https://tls13.xargs.org/

### Primitives

- Symmetric AEAD (AES-GCM, ChaCha20-Poly1305): one key encrypts and authenticates; 16-byte tag;
  per-record nonce derived from the record sequence number (so a reordered/replayed/dropped record
  fails to decrypt).
- Key exchange (EC)DHE: ephemeral X25519 (32-byte shares). Ephemeral keys → forward secrecy: a
  later theft of the server's long-term key does not decrypt recorded sessions. TLS 1.2 static RSA
  key exchange had no forward secrecy; TLS 1.3 removed it.
- Post-quantum hybrid X25519MLKEM768: client share 1,216 bytes (1,184 ML-KEM + 32 X25519), server
  share 1,120 bytes (RFC 10024, August 2026, Proposed Standard, defines X25519MLKEM768,
  SecP256r1MLKEM768, SecP384r1MLKEM1024: https://datatracker.ietf.org/doc/rfc10024/ ; also
  netmeister.org/blog/tls-hybrid-kex.html). Pushes the
  ClientHello past one ~1,500-byte packet. Chrome 124 shipped Kyber draft (Apr 2024), Chrome 131
  switched to X25519MLKEM768 (Nov 2024). Cloudflare Radar: client PQ support > 60% in February
  2026 (from < 3% at start of 2024); about 10% of origins support it.
  https://blog.cloudflare.com/radar-origin-pq-key-transparency-aspa/
  Threat it addresses: "harvest now, decrypt later".
- Signatures (ECDSA, RSA-PSS, Ed25519) prove possession of the private key (CertificateVerify signs
  the handshake transcript).
- Cost: Google 2010 (Langley, Modadugu, Chang), Gmail on HTTPS: < 1% CPU, < 10 KB memory per
  connection, < 2% network overhead, no extra machines.
  https://www.imperialviolet.org/2010/06/25/overclocking-ssl.html

### Certificates, chains, trust stores

- X.509 cert: subject, Subject Alternative Names (what browsers check), issuer, validity
  notBefore/notAfter, public key, extensions (basicConstraints CA:FALSE, keyUsage, EKU serverAuth),
  CA signature. Chain: leaf → intermediate(s) → root in the client's trust store. Server must send
  the intermediates (missing intermediate = classic "works in Chrome, fails in curl/Python" bug,
  because browsers cache/fetch intermediates via AIA, other clients don't).
- Mozilla root store, measured via curl's extract (https://curl.se/ca/cacert.pem), "as of Fri Sep 25
  2026": 121 roots trusted for TLS. Any of them can issue for any name → Certificate Transparency.
- Certificate Transparency (RFC 6962; v2 RFC 9162): public append-only logs; CA gets SCTs. Chrome
  policy: embedded SCTs from ≥ 2 distinct logs for ≤ 180-day certs, ≥ 3 for longer; ≥ 2 distinct
  operators. https://googlechrome.github.io/CertificateTransparency/ct_policy.html
  Search logs at https://crt.sh.
- DigiNotar (2011): rogue *.google.com cert, revoked 29 Aug 2011; Fox-IT interim report found about
  300,000 unique IPs requesting google.com with it, > 99% from Iran; 531 rogue certs; DigiNotar went
  bankrupt. https://www.sec.gov/Archives/edgar/data/1044777/000119312511241796/dex992.htm
  (Fox-IT interim report as filed). This is the motivating story for CT.
- Revocation: CRLs and OCSP. OCSP leaks browsing to the CA and soft-fails. Let's Encrypt ended OCSP:
  URLs removed from certs 7 May 2025, responders off 6 Aug 2025; CRLs only.
  https://letsencrypt.org/2024/12/05/ending-ocsp/ (ISRG post: https://isrg.org/post/ending-ocsp/)
  Chrome 148 stopped accepting SCTs in stapled OCSP responses (CT policy page).
- Let's Encrypt March 2020: CAA rechecking bug, 3,048,289 certs to revoke with ~5 days notice; 1.7M+
  replaced in time; rest left to expire rather than break sites.
  https://community.letsencrypt.org/t/revoking-certain-certificates-on-march-4/114864

### Lifetimes and automation

- CA/B Forum SC-081v3 (passed April 2025): max validity 398 → 200 days (15 Mar 2026) → 100 days
  (15 Mar 2027) → 47 days (15 Mar 2029). SAN validation data reuse ends at 10 days by 2029.
  https://cabforum.org/2025/04/11/ballot-sc081v3-introduce-schedule-of-reducing-validity-and-data-reuse-periods/
- Let's Encrypt (docs updated 22 Jul 2026): 90-day default; optional 6-day `shortlived`; `tlsserver`
  45-day opt-in from 13 May 2026; `classic` → 64 days on 10 Feb 2027 (10-day authz reuse) → 45 days
  on 16 Feb 2028 (7-hour authz reuse). Recommends ARI (ACME Renewal Information) and renewing at
  about two-thirds of lifetime; warns hardcoded 60-day renewal intervals break.
  https://letsencrypt.org/docs/cert-lifetimes/ https://letsencrypt.org/2025/12/02/from-90-to-45
- Let's Encrypt stopped expiration emails 4 June 2025.
  https://letsencrypt.org/2025/06/26/expiration-notification-service-has-ended/
- Let's Encrypt scale: "frequently issuing ten million certificates per day" (late 2025, 10-year
  retrospective).
- ACME RFC 8555 (March 2019). http-01 (file at /.well-known/acme-challenge/<token> on port 80),
  dns-01 (TXT at _acme-challenge.<name>; required for wildcards), tls-alpn-01 (RFC 8737).
  DNS-PERSIST-01 expected 2026.
- cert-manager: default renewBefore is 2/3 of duration for short certs (docs FAQ).

### mTLS and service meshes

- Server sends CertificateRequest; client sends Certificate + CertificateVerify. The server now
  knows *which service* is calling: identity for authorization.
- Istio: istiod CA signs workload certs from CSRs generated by the agent (key never leaves the
  pod); SDS to Envoy; modes PERMISSIVE (default mesh-wide when unset), STRICT, DISABLE.
  https://istio.io/latest/docs/concepts/security/  Default workload cert TTL 24 h
  (DEFAULT_WORKLOAD_CERT_TTL), rotated well before expiry. Identities are SPIFFE IDs like
  spiffe://cluster.local/ns/default/sa/payments.

### Where TLS terminates

- Cloudflare SSL modes: Off; Flexible (HTTPS to visitor, *plain HTTP to origin*); Full (HTTPS to
  origin, no cert validation); Full (strict) (validated); Strict SSL-only origin pull.
  https://developers.cloudflare.com/ssl/origin-configuration/ssl-modes/
  Flexible + an origin that redirects HTTP→HTTPS = classic infinite redirect loop.
- AWS ALB: console default policy ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09 (as of Oct 2026); CLI /
  CloudFormation default is still ELBSecurityPolicy-2016-08. Backend policy not selectable.
  https://docs.aws.amazon.com/elasticloadbalancing/latest/application/describe-ssl-policies.html
- AWS EC2 data protection: inter-AZ and inter-region traffic encrypted at physical layer; some
  Nitro instance types encrypt instance-to-instance traffic automatically (AEAD, 256-bit) only when
  same region, same/peered VPC, and not through a load balancer or transit gateway. Customer is
  still responsible for TLS between clients and instances.
  https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/data-protection.html
- Google MUSCULAR (Oct 2013, Washington Post via Snowden documents): NSA slide "SSL added and
  removed here" showing traffic unencrypted inside Google's private links; Google announced
  encrypting inter-datacentre traffic in early Nov 2013. https://en.wikipedia.org/wiki/MUSCULAR
  (use the Wikipedia article as an index; the original WaPo article is behind a paywall).

### Configuration baselines

- Mozilla server-side TLS guidelines v6.0 (https://ssl-config.mozilla.org/guidelines/latest.json):
  modern = TLS 1.3 only, ECDSA certs, oldest clients Firefox 63 / Chrome 70 / Android 10 / Safari
  12.1 / OpenSSL 1.1.1; intermediate = TLS 1.2 + 1.3, ECDHE + AEAD suites only, oldest Android
  4.4.2, IE 11 on Windows 10, Java 8u161. HSTS 2 years (63072000 s).
- Cloudflare 0-RTT: off by default; only GET, HEAD, OPTIONS; adds `Early-Data: 1` to origin.
  https://developers.cloudflare.com/speed/optimization/protocol/0-rtt-connection-resumption/
- RFC 8470 (Using Early Data in HTTP): `Early-Data: 1` header, `425 Too Early` status.

## Real numbers

- Record ≤ 16 KB; tag 16 bytes; X25519 share 32 bytes; X25519MLKEM768 share 1,216 / 1,120 bytes.
- Ticket lifetime ≤ 7 days.
- Handshake: TLS 1.3 = 1 RTT (0 with early data), TLS 1.2 = 2 RTT.
- Lifetimes: 398 → 200 (Mar 2026) → 100 (Mar 2027) → 47 days (Mar 2029). Istio workload 24 h.
- 121 Mozilla TLS roots (Sep 2026).

## Common misconceptions

- "HTTPS / padlock means the site is safe" — it means the connection is private and the name is
  verified; phishing sites have valid certificates too.
- "Encryption is enough" — without integrity, ciphertext can be edited (malleability); without
  authentication, you may be encrypting to the attacker (MITM).
- "The certificate is secret" — it is public; the private key is the secret. Anyone can download
  and present your cert; only the key holder can produce CertificateVerify.
- "TLS hides everything" — metadata leaks: IPs, SNI (unless ECH), timing, sizes.
- "Internal traffic doesn't need TLS" — MUSCULAR; lateral movement; compliance (PCI DSS).
- "`verify=False` is fine for internal calls" — it turns TLS into encryption to whoever answers.
- "TLS is slow" — 2010 numbers; TLS 1.3 is 1 RTT; AES-NI.
- "Revocation works" — mostly soft-fail; short lifetimes are the real answer.
- SSL vs TLS naming; "SSL certificate" is a TLS certificate.
- Encryption in transit vs at rest: different threat, different page.

## Sourced incidents

- Equifax 2017 (GAO-18-559, Aug 2018): inspection device's certificate expired about 10 months
  before the breach, so encrypted traffic was not inspected; attackers active about 76 days; noticed
  only after the certificate was replaced (29 July 2017); 145.5 million US consumers.
  https://www.gao.gov/products/gao-18-559
- Ericsson / O2, 6 Dec 2018: expired certificate in two SGSN-MME software versions; O2 UK data down
  most of the day (up to ~32 M UK users incl. MVNOs; SoftBank Japan also hit).
  https://www.ericsson.com/en/press-releases/2018/12/update-on-software-issue-impacting-certain-customers
- Windows Azure storage, 22 Feb 2013: HTTPS certificates expired in all regions; updated certs were
  in the secret store but the release wasn't flagged as containing cert updates and was delayed;
  alerting stopped because the store had the new cert. 12:29 PST 22 Feb → 00:09 PST 23 Feb,
  about 11.5 h. Microsoft's post-mortem (old MSDN URL now dead) summarised by InfoQ:
  https://www.infoq.com/news/2013/03/feb22_azure_outage
- Microsoft Teams, 3 Feb 2020: expired authentication certificate, about 3 hours (press reports).
- Starlink, April 2023: expired ground-station certificate (Musk's post; secondary sources only).
- DigiNotar 2011 (above). Heartbleed 2014 (CVE-2014-0160): OpenSSL 1.0.1–1.0.1f heartbeat read up to
  64 KB of server memory, including private keys; ~17% of trusted HTTPS servers (Netcraft).
  https://heartbleed.com/
- Firesheep (Oct 2010): one-click session hijacking on open Wi-Fi because sites used HTTPS only for
  login. Comcast Xfinity hotspots injecting JavaScript into HTTP pages (2014).

## How explainers structure it, and what they leave out

- Cloudflare Learning "What is TLS": benefits, handshake overview, certificates. Short; no failure
  modes, nothing on operating certs.
- HPBN ch. 4 (Grigorik, 2013): performance view (RTTs, session resumption, OCSP stapling, record
  size). Predates TLS 1.3.
- The Illustrated TLS 1.3 Connection: every byte. Superb reference, assumes you already know why.
- Typical blog posts: "symmetric vs asymmetric, then handshake diagram, then padlock". They rarely
  show *why* encryption without integrity or without authentication fails, rarely cover where TLS
  terminates in real architectures, mTLS identity, verify=False, missing intermediates, and
  certificate operations — which is where production outages actually come from. That is our angle:
  build the three properties up from broken versions, then run it in production.

## Source list for Further reading

Specs: RFC 9846, RFC 8996, RFC 8555, RFC 8737, RFC 6962/9162, RFC 8470, RFC 6797 (HSTS),
RFC 9849 (ECH), CA/B SC-081v3, Chrome CT policy, Mozilla server-side TLS v6.0, Istio security
concepts, Cloudflare SSL modes and 0-RTT docs, AWS EC2 data protection, AWS ALB policies, Let's
Encrypt lifetimes / 45-day plan / ending OCSP / ending emails.

Engineering: Langley "Overclocking SSL", Cloudflare "Why TLS 1.3 isn't in browsers yet", Cloudflare
Radar PQ post, GAO-18-559, Ericsson press release, Azure Feb 2013 post-mortem, Fox-IT DigiNotar
interim report, Let's Encrypt 2020 revocation thread, heartbleed.com, netmeister hybrid kex.

Explainers: The Illustrated TLS 1.3 Connection, HPBN ch. 4, Cloudflare Learning.

## Re-check, 2026-10-21 (page trimmed to the reading budget)

- Let's Encrypt: 64-day default from 10 February 2027 (announced 7 October 2026; staging from
  14 October 2026); 45 days still planned for February 2028; 90-day default until then.
  https://letsencrypt.org/2026/10/07/64-day-certs
- AWS ALB: console default still ELBSecurityPolicy-TLS13-1-2-Res-PQ-2025-09; CLI / CloudFormation /
  CDK default still ELBSecurityPolicy-2016-08.
  https://docs.aws.amazon.com/elasticloadbalancing/latest/application/describe-ssl-policies.html
- Mozilla root count (121, Sept 2026), Cloudflare 0-RTT methods and Istio 24 h default not re-fetched:
  those hosts were unreachable from this session; values from 2026-10-18 kept.

## Rewrite, 2026-10-22 (owner's standing feedback: hook question, mechanisms, no padding)

New angle: what the handshake actually proves (CertificateVerify over the transcript), what it
leaves visible, which keys undo forward secrecy, 0-RTT replay in a cluster, chain building,
revocation, 47-day lifetimes, mesh mTLS pitfalls, termination. Dropped: the Friday-night story,
bit-flip demo, ACME step-through, handshake round-trip measurement (needs the internet; the
foundations page covers round trips), certificate field anatomy, the version/attack history list.

New facts and sources (WebSearch; WebFetch cannot resolve hosts here):

- Session tickets and forward secrecy. Langley, "How to botch TLS forward secrecy" (27 June 2013):
  TLS 1.2 ticket contains the session state incl. master secret, encrypted under a STEK; servers
  often generate one STEK at startup and keep it for months.
  https://imperialviolet.org/2013/06/27/botchingpfs.html . Valsorda: resumed connections without
  DH have no FS against STEK compromise. https://words.filippo.io/we-need-to-talk-about-session-tickets/
  TLS 1.3: psk_dhe_ke mixes fresh (EC)DHE; early data keys come from the PSK alone (RFC 8446 2.3).
- 0-RTT anti-replay: RFC 8446 section 8 (8.1 single-use tickets, 8.2 ClientHello recording, 8.3
  freshness checks). Guarantee is at most once per server instance; freshness window for internet
  clients on the order of 10 s (genart review of rfc8446bis). Cross-zone replay when state is not
  shared. https://datatracker.ietf.org/doc/html/rfc8446#section-8
- Traffic analysis: Miller, Huang, Joseph, Tygar, "I Know Why You Went to the Clinic" (arXiv
  1403.0297 / PETS 2014): 6,000+ pages on 10 sites, 89% page identification (PETS version: 90%);
  defence reduces to 27% (PETS: 25%) for 9% more traffic. https://arxiv.org/abs/1403.0297
- BREACH (2013, CVE-2013-3587): HTTP compression + reflected input recovers secrets from response
  sizes; mitigations: per-response masking of tokens, separating secrets from input, length hiding.
  https://breachattack.com/
- ECH: RFC 9849, Proposed Standard, March 2026. https://www.rfc-editor.org/rfc/rfc9849.html
  Browser defaults not confirmed from primary sources in this session (Chrome 117/118 shipped ECH
  in 2023 per secondary sources); page avoids stating browser defaults.
- Revocation: Firefox CRLite on for all desktop users from Firefox 137; OCSP disabled for DV certs in
  Firefox 142; updates every 12 h; covers certs in CT logs whose CAs publish CRLs.
  https://hacks.mozilla.org/2025/08/crlite-fast-private-and-comprehensive-certificate-revocation-checking-in-firefox/
  Chrome CRLSets: curated, pushed via component updates, emergencies first; Chrome stopped online
  checks in most cases (Langley 2014, https://www.imperialviolet.org/2014/04/29/revocationagain.html).
  Let's Encrypt: Must-Staple requests fail from 30 Jan 2025 (except prior users), ignored from 7 May
  2025; OCSP responders off 6 Aug 2025. https://letsencrypt.org/2024/12/05/ending-ocsp/
- Missing intermediates: Firefox preloads all CCADB-disclosed intermediates (over 2,000 in 2020),
  never implemented AIA fetching; Chrome fetches via AIA.
  https://blog.mozilla.org/security/2020/11/13/preloading-intermediate-ca-certificates-into-firefox/
- TLS 1.2 sends the certificate in the clear; TLS 1.3 encrypts everything after ServerHello
  (RFC 8446). Verified locally with examples/tls observer: CA name readable in 1.2, not in 1.3.
- Record overhead measured locally (observer example, OpenSSL 3.0.13, TLS_AES_256_GCM_SHA384 /
  ECDHE-ECDSA-AES256-GCM-SHA384): TLS 1.3 record length = plaintext + 17; TLS 1.2 = plaintext + 24.
- Istio: PeerAuthentication PERMISSIVE accepts mTLS and plaintext and is the default; STRICT rejects
  plaintext. 24 h default workload cert TTL confirmed only by secondary sources (oneuptime.com,
  Feb 2026); rotation point reported as 50% or 80% of lifetime by different sources, so the page
  makes no claim about when rotation happens; it states only the 24 h default.
- Envoy: x-forwarded-client-cert is sanitized by default when forward_client_cert_details is unset.
  https://envoyproxy.io/docs/envoy/latest/configuration/http/http_conn_man/headers
- Post-quantum ClientHello size breaking middleboxes: tldr.fail (David Adrian et al.) documents
  servers/middleboxes that fail when the ClientHello spans two packets. https://tldr.fail/
  (not re-fetched this session; double-check).
- CAA records: RFC 8659; CAs must check before issuance. https://www.rfc-editor.org/rfc/rfc8659

Sim numbers (seed 42, headless test bundled with esbuild):
- ReplaySim, 5 simulated minutes, 8 servers, 4 copies: none 797/800 copies run (3 in flight);
  per-server cache 570/800 (71%; theory 72.5%); shared cache 0 (997 lookups); no POST early 0
  (200 POSTs lose 0-RTT). Per-server with 1/2/4/16 servers: 0/189/409/676 of 800 run.
  12 servers, 3 copies, 30 min: 3,063 of 3,600 run (2.55 per transfer; theory 2.53).
- SizeLeakSim, 5 min: no padding 82% named; padding 1/2/4/8/16/32 KB: 78/70/59/44/27/21% with
  2/3/6/12/23/52% extra bytes; noise 0/10/20%: 100/51/34%.
- RenewalSim, 2 years: 47-day default: 139 certs, 9 breakages, 0 outage days; alert 0: 27 days;
  6-day: 12 days; 6-day with 1-day fix: 0.

## Fresher read (2026-11-07, rewrite under the November standard)

Rewritten with `/add-topic --update`: Part 1 "Understand it" added (the question, one payment over
café Wi-Fi in eight numbered steps, the new `MentalModel` diagram, seven building blocks in four
steps, "If you stop here"); Part 2 opens with "Going deeper" and the sharp questions. The old
opening primer (symmetric vs public-key) and the old "core idea" primer (hash, toy RSA signature)
moved into the building blocks, and the Diffie-Hellman toy exchange with its figure moved to the
key-exchange building block, so Part 2 builds on them instead of restating them. "Where TLS ends"
became the "Choosing where TLS ends" section. Code blocks unchanged (identical to `examples/tls/`).
Min read 44 → 61.

Fixed after reading as a final-year student:

- Terms used before they were explained, now introduced first: bits, bytes, hex, KB; key, cipher,
  symmetric, AES, ChaCha20; tag, MAC, AEAD; hash, SHA-256; key pair, public and private key,
  signature, `mod`; key exchange, key share, Diffie-Hellman, X25519; certificate, CA, trust store,
  root and intermediate (all Part 1). In Part 2: record, nonce, man in the middle, fingerprint (in
  the example output), transcript, Finished, group, key derivation and HKDF, SNI, ALPN, flight,
  downgrade, wildcard, Certificate Transparency, inspection proxy, session secret, cluster, load
  balancer, session resumption, rotate, quantum computer, middlebox, origin server, header and
  content type, plaintext, padding and buckets, compression, CSRF token, RTT, replay, replay cache,
  ticket age, idempotency key, AIA, OpenSSL, revoke, OCSP and soft-fail, stapling, Must-Staple,
  domain-validated, domain validation, challenge, ARI, CDN, pinning, Java keystore, mTLS,
  workload, service mesh, sidecar, SPIFFE, service account, namespace, pod, API gateway, edge,
  termination choices, zero trust, zones and regions, fail open, trust bundle, TLS policy,
  CloudFormation, data at rest, metadata, Unix socket, WireGuard/IPsec, private CA, cipher suite
  name, ECDHE (check-yourself question).
- Numbers now show their origin: 17 bytes of overhead (16-byte tag + hidden content type); 2^256
  keys has 78 digits; 2^128 tag guesses (16 bytes = 128 bits); 47-day example certificate
  (1 October to 17 November); about 16 days left at two-thirds of 47 days; about eight manual
  renewals a year (365 ÷ 47); 72% of replayed copies running (8 × (1 − (7/8)^5) ≈ 3.9 servers
  reached, minus the one that ran the original); 1,216-byte share = 1,184 + 32; 8% = 1 in 12;
  13 months for 398 days.
- Missing steps added: why a chain (roots kept offline, intermediates sign day to day); why every
  server in a cluster needs the same STEK; why the record nonce matters (stream reuse); a worked
  forward-secrecy example (recording of the ₹100 payment, key leaked in 2027); a worked mTLS
  example (`orders` calling `payments`); a "read it like this" paragraph after the observer code,
  including how two bytes become a length.
- Figures: a sentence before the record figure says what a header byte is and why we look at
  bytes; the key-exchange figure now sits in the building block that explains `mod` first.

After Part 1 alone, a student could say: "When I open my bank's site, my browser and the bank each
send half of a key exchange in public and both work out the same secret key, which never crosses
the network. The bank sends a certificate saying which public key is its own, signed by a company
my device trusts, and then signs our conversation with the matching private key, which nobody else
has, so a café router cannot pretend to be the bank. After that everything is encrypted and tagged,
so the router cannot read or change it, though it still sees which site I visit and how much data
flows."

Not changed, flagged for the owner: several sources and incidents on the page predate 2020
(DigiNotar 2011, Langley 2010/2013/2014, Miller et al. 2014, BREACH 2013, Azure 2013, MUSCULAR
2013, Equifax/GAO 2018). They were kept because this rewrite was told to keep the existing
incidents and sources; they conflict with the "no information older than 2020" rule and need a
decision.

## Reframe and split, 2026-12-01 (standing feedback 17-19)

Split: certificate operations moved to a sub-page, `tls-in-production` (chain building, revocation,
lifetimes and renewal, mTLS in a mesh, where TLS ends). Its notes are in
`research/tls-in-production.md`. This page keeps Part 1, the handshake, the trusted-CA limit,
forward secrecy and tickets, post-quantum, what an observer sees, 0-RTT, and the `verify=False`
example. Min read 62 → 57; the sub-page reads in 34.

Reframed per feedback 17:

- Part 1 opens with a picture (a courier who opens every parcel) and a mapping table before the
  eight steps; Mallory's three moves became a table; two confusions named out loud (the certificate
  is not secret; the padlock does not mean honest).
- Building blocks: each starts from a picture (lockbox, seal, rubber stamp, paint mixing, passport)
  and names its confusion (encrypted is not tamper-proof; a hash is not encryption; signing is not
  encrypting). Key exchange: paint picture with mapping table, then a "who knows what" state table
  for the toy numbers (19^6 = 47,045,881 = 23 × 2,045,473 + 2, checked in Python).
- Going deeper: the promise sentence now has a map table of where each qualifier breaks and where
  it is covered. Record nonces: a state table for two swapped records.
- Signature fix: Mallory's options as a scenario table from laziest to strongest; the old attack
  table keeps only the two rows not covered there (replay, downgrade).
- Forward secrecy: a map of the four keys first, then one setup (recording on Monday 7 December
  2026, a leak in 2027) and three scenarios; tickets taught with a hotel-envelope picture and
  mapping table; same theft under TLS 1.2 and TLS 1.3 side by side; nginx ticket config decoded.
- Observer: padding shown on the two clinic pages with and without 16 KB buckets.
- 0-RTT: tea-stall picture and mapping table; a two-server setup with four scenarios and cache
  state; probability refresher before the counting; three defences in one table with a one-line
  way to remember each; nginx early-data config decoded.
- Build it yourself: the `verify=False` lines decoded in a table (Python defaults checked locally:
  `create_default_context()` gives CERT_REQUIRED, check_hostname True, minimum TLS 1.2).

New facts and sources (WebFetch, 2026-12-01):

- nginx SSL module (https://nginx.org/en/docs/http/ngx_http_ssl_module.html): defaults
  `ssl_session_tickets on`, `ssl_early_data off`, `ssl_protocols TLSv1.2 TLSv1.3` (since 1.23.4),
  `ssl_verify_client off`, `ssl_stapling off`. `ssl_session_ticket_key`: file of 80 or 48 random
  bytes (`openssl rand 80`); only the first key encrypts, others decrypt; needed to share keys
  between servers; without it a random key is used (rotated automatically with a shared session
  cache). Early data: "subject to replay attacks"; pass `$ssl_early_data` to the backend; OpenSSL's
  anti-replay is disabled because it interferes with session resumption. `ssl_certificate`: primary
  certificate first, then intermediates.
- Dropped Valsorda's session-ticket post (2017, not famous history); RFC 8446 and Langley 2013
  cover the point. Langley 2010 (Gmail CPU cost), Langley 2013, Miller 2014, BREACH 2013 and
  DigiNotar 2011 are now labelled "kept as history" and are not used for current numbers.

Broken link found, not fixed (another page): `traffic/proxy-lb-gateway.mdx` links to
`/networking/tls/#where-tls-ends-inside-your-system`, a heading that no longer exists; the section
is now "Choosing where TLS ends" on `/networking/tls-in-production/#choosing-where-tls-ends`.

### Fresher read (2026-12-01)

Read top to bottom as a final-year student. Fixed: the replay-copy count used a probability without
a refresher (added, with the count in five numbered steps); a "never reached" cell in the record
table was unclear (now says the connection is already closed); HAProxy named without saying what
it is; two banned words. Open items: none.

### Reviewer fixes (2026-12-01, second commit)

Dates aligned (payment recorded Monday 2 November 2026, inside the certificate's 1 October to
17 November validity); downgrade row says why the marker cannot be stripped (the server random is
in the signed transcript); the unexplained reflection clause in key derivation replaced; 0-RTT now
pointed to plainly before its section, `psk_dhe_ke` dropped; padding ratio fixed (16,401 ÷ 1,217 ≈
13.5); interview answer reworded ("No, she can win if…"); step 5 explains fingerprint and signing in
plain words; "What a trusted CA can still do" and "Harvest now, decrypt later" each got a picture,
a mapping table, one setup and a scenario table; the "certificate is public, the signature is the
proof" point trimmed to Part 1 and the Recap. Open items: none.
