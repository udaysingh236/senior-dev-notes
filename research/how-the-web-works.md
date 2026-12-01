# Research notes: What Happens When You Type a URL

Track: `foundations` · Slug: `how-the-web-works` · Order: 1 · Post #: new · Researched: 2026-10-18

Notes for understanding, not for pasting. Quotes kept under 15 words.

## Key facts, with sources

### URL and the address bar

- URL syntax: scheme, authority (userinfo, host, port), path, query, fragment. RFC 3986 §3.
  Browsers actually follow the WHATWG URL Standard, which is more forgiving than RFC 3986.
  https://www.rfc-editor.org/rfc/rfc3986#section-3 · https://url.spec.whatwg.org/
- The fragment (`#...`) is never sent to the server; it is handled by the browser. RFC 3986 §3.5.
- Chrome's UI thread first decides whether the input is a search query or a URL (the omnibox is
  both). https://developer.chrome.com/blog/inside-browser-part2
- Non-ASCII host names are converted to punycode (IDNA) before DNS. (alex/what-happens-when)
- HSTS (RFC 6797): a site sends `Strict-Transport-Security`; the browser then only uses HTTPS
  for that host for `max-age`. The preload list is built into Chrome and used by Firefox,
  Safari, Edge. Requirements: max-age ≥ 31536000, includeSubDomains, preload. Removal takes
  months. Chrome and Safari already upgrade HTTP navigations to HTTPS by default (hstspreload.org).
  https://hstspreload.org/
- Google announced (Oct 2025) that Chrome 154, scheduled for October 2026, turns on
  "Always Use Secure Connections" by default: Chrome asks before first visiting a public HTTP
  site. Chrome 147 (April 2026) enabled it for Enhanced Safe Browsing users. In their test,
  warnings appeared on < 3% of navigations. https://blog.google/security/https-by-defau/
  Could not confirm on 2026-10-18 that 154 has reached stable. Write "scheduled for".

### DNS

- Lookup chain: browser cache → OS stub resolver/cache → recursive resolver (ISP, 1.1.1.1,
  8.8.8.8) → root → TLD → authoritative. RFC 1034/1035.
  https://www.rfc-editor.org/rfc/rfc1034 · https://www.rfc-editor.org/rfc/rfc1035
- Root server system: 13 identities (A–M), 12 operators, 2,047 instances (root-servers.org,
  read 2026-10-17). Anycast: one address, many physical servers. https://root-servers.org/
- Measured with our `dns_walk.py` from a network in India (Cloudflare edge in Mumbai), 2026-10-18: root 126 ms,
  .com TLD 122 ms, Cloudflare authoritative 12 ms; total cold walk 265 ms. com. NS referral TTL
  172800 s (2 days); example.com A TTL 300 s; github.com A TTL 60 s; www.wikipedia.org is a
  CNAME to dyna.wikimedia.org (TTL 86400), whose A has TTL 180. Cold walk for wikipedia 810 ms.
  Through the OS resolver (cached): 15–40 ms.
- Cloudflare says most 1.1.1.1 queries are answered under 10 ms (from cache) during the Facebook
  outage post.
- Glue records: the parent zone sends name server addresses with the referral, to avoid a
  chicken-and-egg lookup.

### TCP

- Three-way handshake SYN / SYN-ACK / ACK; client can send data with the ACK, so cost = 1 RTT
  before the first request byte. RFC 9293. https://www.rfc-editor.org/rfc/rfc9293
- Initial congestion window 10 segments, max 14,600 bytes (RFC 6928, April 2013): the
  origin of the "14 KB rule" — what fits in the first round trip of data.
  https://www.rfc-editor.org/rfc/rfc6928
- Happy Eyeballs v2 (RFC 8305): query AAAA and A together; prefer IPv6; 50 ms resolution delay;
  stagger connection attempts by 250 ms (min 100 ms, max 2 s); first to succeed wins.
  https://www.rfc-editor.org/rfc/rfc8305
- Default connect timeouts measured 2026-10-18 against an unanswered address (10.255.255.1):
  Windows 11 21.1 s; Linux (WSL, tcp_syn_retries=6) 134.8 s; Node 24 `fetch` (undici)
  10.8 s (UND_ERR_CONNECT_TIMEOUT); Python `urllib` with no timeout: waits for the OS.

### TLS

- TLS 1.3: full handshake is 1 RTT; 0-RTT resumption possible with a PSK, but 0-RTT data can
  be replayed. RFC 8446 (Aug 2018), now obsoleted by RFC 9846 (July 2026), a minor revision
  keeping the version number, which also obsoletes RFC 5246 (TLS 1.2).
  https://www.rfc-editor.org/rfc/rfc9846.html
- TLS 1.2 full handshake: 2 RTT. (Cloudflare TLS 1.3 explainer.)
  https://blog.cloudflare.com/rfc-8446-aka-tls-1-3/
- ClientHello carries SNI (server_name: which site), ALPN (h2 or http/1.1), key_share.
- Encrypted Client Hello (hides SNI): RFC 9849, 2026, Proposed Standard.
  https://www.rfc-editor.org/info/rfc9849
- Cert validity (CA/B Forum ballot SC-081v3, approved 11 April 2025): max 398 → 200 days from
  15 March 2026, 100 days from 15 March 2027, 47 days from 15 March 2029.
  https://cabforum.org/2025/04/11/ballot-sc081v3-introduce-schedule-of-reducing-validity-and-data-reuse-periods/ (passed 25-0-5; per-step dates from DNSimple/Sectigo summaries)
  Let's Encrypt: 90 days default; 6-day short-lived certs available; plan to 45 days by Feb 2028.
  https://letsencrypt.org/docs/cert-lifetimes/
- Post-quantum key agreement: 52% of Cloudflare's human traffic by early Dec 2025.
  https://blog.cloudflare.com/radar-2025-year-in-review

### HTTP and protocols

- Semantics: RFC 9110; HTTP/1.1: RFC 9112; HTTP/2: RFC 9113; HTTP/3: RFC 9114 (June 2022) over
  QUIC RFC 9000 (May 2021). QUIC combines transport + TLS 1.3 handshake → 1 RTT before request.
- Browser learns about HTTP/3 from `alt-svc: h3=":443"` header (we saw it on example.com) or
  from DNS HTTPS records (RFC 9460, Nov 2023).
- Cloudflare Radar 2025: HTTP/2 50%, HTTP/1.x 29%, HTTP/3 21% of requests, largely unchanged
  from 2024. IPv6: 29% of dual-stack requests.
- Web Almanac 2025 (page weight chapter, July 2025 crawl): median home page 2,862 KB desktop,
  2,559 KB mobile; ~80 / 75 requests; JS ~697 / 632 KB; images ~1,059 / 911 KB.
  https://almanac.httparchive.org/en/2025/page-weight

### Latency

- Light in fibre ≈ 200,000 km/s (refractive index ~1.5), so ~5 µs per km one way, ~1 ms RTT
  per 100 km of fibre, before any routing. https://hpbn.co/primer-on-latency-and-bandwidth/
- AWS inter-region latency (cloudping.co, read 2026-10-18): Mumbai→N. Virginia ~187 ms,
  Mumbai→London ~113 ms, Mumbai→Singapore ~62 ms.
- Measured: example.com (Cloudflare edge in Mumbai, CF-RAY suffix BOM): TCP connect 11–22 ms.
  badssl.com (Google Cloud, US): TCP connect ~230 ms.

### Rendering

- MDN: DOM, CSSOM, render tree, layout, paint, composite; preload scanner; CSS is render
  blocking and blocks JS; classic scripts block the parser; `async` / `defer`; 16.67 ms frame.
  https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work
- Chrome navigation: browser process (UI thread, network thread), renderer process picked in
  parallel, MIME sniffing, Safe Browsing, commit.
  https://developer.chrome.com/blog/inside-browser-part2

## Misconceptions and confusing points

- "DNS lookups go to the root every time." No: resolvers cache; root/TLD referrals are cached for
  2 days. Most lookups are answered from a cache within milliseconds.
- "The URL fragment is sent to the server." It is not.
- "HTTPS is slow." TLS 1.3 adds 1 RTT, often 0 with resumption; QUIC merges it with transport.
- MDN's page says TLS takes "five more round trips" and "eight round trips" in total; that counts
  messages, not round trips, and describes old TLS. TLS 1.3 is 1 RTT. Good confusion to flag
  gently without naming.
- "Bandwidth makes pages fast." For small resources, round trips (latency) dominate.
- Wildcard certificates cover exactly one label: `*.badssl.com` does not cover
  `wrong.host.badssl.com` (we saw this in probe output).
- "A 301 is a cheap redirect." It costs a full extra round trip (often a new connection to a
  new host) and browsers cache 301s, so a mistaken one sticks.
- TTL changes don't take effect until the old TTL expires everywhere (Slack DNSSEC: DS TTL of
  24 h controlled by the parent zone).

## Real incidents (sourced)

- **Facebook, 4 Oct 2021.** Maintenance command took down backbone; DNS servers withdrew their BGP
  routes when they lost contact with data centres, so DNS became unreachable. About 5.5 hours
  of DNS unavailability (15:50–21:20 UTC per Cloudflare); resolvers saw 30× normal query load
  from retries. https://engineering.fb.com/2021/10/05/networking-traffic/outage-details/ ·
  https://blog.cloudflare.com/october-2021-facebook-outage/
- **Slack DNSSEC, 30 Sept 2021.** ~24 h, < 1% of users; ERR_NAME_NOT_RESOLVED; DS record cached
  24 h by .com, plus a Route 53 wildcard NSEC bug. Rollback made it worse.
  https://slack.engineering/what-happened-during-slacks-dnssec-rollout/
- **Cloudflare 1.1.1.1, 14 July 2025.** 62 minutes (21:52–22:54 UTC). A dormant config error
  withdrew 1.1.1.1 routes worldwide; DoH via cloudflare-dns.com mostly stayed up.
  https://blog.cloudflare.com/cloudflare-1-1-1-1-incident-on-july-14-2025/
- **Let's Encrypt DST Root CA X3 expiry, 30 Sept 2021.** Older devices that did not trust the
  newer ISRG root started failing TLS.
  https://letsencrypt.org/docs/dst-root-ca-x3-expiration-september-2021/

## How popular explainers structure it, and what they leave out

- **alex/what-happens-when (GitHub):** keyboard interrupt → OS events → URL parse → HSTS →
  DNS → ARP → socket → TLS → HTTP → server → browser parse/render. Huge depth on hardware
  and OS; no numbers, no latency budget, single httpd server, no CDN/load balancer, little on
  failures, no HTTP/3.
- **Chrome "Inside look at modern web browser" part 2:** browser process architecture and
  navigation steps (UI thread, network thread, renderer, commit). Great on the browser's
  internals, silent on the network costs and the server side.
- **MDN "Populating the page":** navigation (DNS, TCP, TLS), response (14 KB, slow start), then
  critical rendering path in depth. Good on rendering, light on the server side, and counts TLS
  round trips in an outdated way.

**Our angle:** the journey as a time budget measured in round trips, with real numbers; the
server side (CDN, load balancer, app, database) that juniors will actually build; every step as
a place that fails, with the error a browser shows and how to find which step broke; and each
step as the doorway to a later page in the curriculum.

## Sources for Further reading

Specs & official docs
- RFC 3986 URI syntax; WHATWG URL Standard
- RFC 1034 / 1035 DNS; root-servers.org
- RFC 9293 TCP; RFC 6928 initial window; RFC 8305 Happy Eyeballs v2
- RFC 9846 TLS 1.3 (obsoletes 8446); RFC 9849 ECH
- RFC 9110 HTTP semantics; RFC 9114 HTTP/3; RFC 9000 QUIC; RFC 9460 SVCB/HTTPS records
- RFC 6797 HSTS; hstspreload.org
- Let's Encrypt certificate lifetimes; Chrome HTTPS by default announcement

Engineering blogs & data
- Facebook outage details (2021); Cloudflare's view of it (2021)
- Slack DNSSEC rollout (2021)
- Cloudflare 1.1.1.1 incident (2025)
- Cloudflare: A detailed look at RFC 8446
- Cloudflare Radar 2025 Year in Review
- HTTP Archive Web Almanac 2025, page weight

Explainers
- Chrome Developers: Inside look at modern web browser, part 2
- MDN: Populating the page: how browsers work
- alex/what-happens-when
- Ilya Grigorik: High Performance Browser Networking (latency primer)

## Re-check, 2026-10-21 (page trimmed to the 40–45 min budget)

- Let's Encrypt lifetimes re-confirmed: 90-day default, 6-day optional, 45-day default planned for
  16 Feb 2028 (letsencrypt.org/docs/cert-lifetimes, via search; the site was unreachable from the sandbox).
- Chrome 154 "Always Use Secure Connections" by default, October 2026: re-confirmed (Google security blog, Oct 2025).
- Not re-checked (hosts blocked from the sandbox): root-servers.org instance count (2,047) and the
  cloudping.co Mumbai to N. Virginia RTT (about 187 ms). Both last checked 2026-10-18.

## Rewrite, 2026-10-22 (owner's standard: hook question, mechanisms, no padding)

New angle: where the time in a page load goes, counted in round trips; why bandwidth barely
matters for the critical path; what silently resets connection reuse; what HTTP/3 does and does
not fix; caches per layer; why a CDN speeds up uncacheable pages. DNS walk, URL anatomy, HTTP
message format, status codes, rendering pipeline and the DNS incidents were cut (other pages own
them or every engineer knows them).

### New facts and sources

- Belshe (Google), 2010: RTT fixed at 60 ms, 25 popular pages; 5 -> 10 Mbit/s improved page load
  time ~5%; at 10 Mbit/s pages used ~16% of capacity; every RTT reduction kept helping.
  https://www.belshe.com/2010/05/24/
- Mostafa, Wittie, Goel (arXiv 2503.03641, 2025) push back: on mobile, bandwidth matters more for
  Speed Index with large images. https://arxiv.org/html/2503.03641v1
- Linux `net.ipv4.tcp_slow_start_after_idle` default 1 (RFC 2861 behaviour): after idle longer
  than the RTO the cwnd is reduced (halved per RTO idle, not below the restart window). Linux
  min RTO 200 ms. https://www.kernel.org/doc/html/latest/networking/ip-sysctl.html
- Linux `tcp_syn_retries` default 6 -> ~127 s connect timeout (1 s initial RTO; 63 s to the last
  retransmission + 64 s). Before 3.7 the default 5 gave ~180 s. tcp(7) man page.
- Windows: InitialRto 3 s, MaxSynRetransmissions 2 -> 3 + 6 + 12 = 21 s (ServerFault, Catchpoint
  docs, Thales docs for netsh defaults). Matches the measured 21.1 s.
- Chromium: 6 sockets per group for normal HTTP/1.1 pools, 255 for WebSockets
  (net/socket/client_socket_pool_manager.cc, main branch, read 2026-10-22).
- HTTP/2 connection coalescing: reuse a connection for another host if it resolves to the same IP
  (implementation-specific) and the certificate covers the host (RFC 7540/9113 §9.1.1).
  Browsers differ in heuristics (Stenberg, 2016 blog).
- Fonts load in anonymous CORS mode; separate socket pool; preconnect needs `crossorigin`
  (web.dev preconnect article; Grigorik 2015 "Eliminating roundtrips with preconnect").
- HTTP cache partitioning: Chrome 86 (Oct 2020), keyed by top-level site and frame site; Firefox
  85 (Jan 2021); Safari earlier. https://developer.chrome.com/blog/http-cache-partitioning
- Chromium network state partitioning (Intent to Ship, 2022): connections (H1/H2/H3/WebSocket),
  DNS cache, ALPN/H2 support info, TLS/H3 resumption keyed by network partition key; Chromium
  may open up to 6 connections when it does not know H2/H3 support. Shipping milestone not
  confirmed in search. https://groups.google.com/a/chromium.org/g/blink-dev/c/tJa6uzXu_IA
- Cloudflare 2016: nginx fixed 16 KB TLS records (`ssl_buffer_size`); dynamic record sizing
  patch starting at 1369 bytes. https://blog.cloudflare.com/optimizing-tls-over-tcp-to-reduce-latency/
- CDN Planet Feb 2017 initcwnd survey: Akamai 32, CacheFly 46, Cloudflare and Fastly 10; 6 of 15
  CDNs at 10. Dated. https://www.cdnplanet.com/blog/initcwnd-settings-major-cdn-providers/
- Stenberg, HTTP/3 explained: at around 2% packet loss HTTP/1 users tend to do better than
  HTTP/2 users (several connections, so a loss stalls only one). Illustrative, not a study.
- RFC 9308 (QUIC applicability): measurement studies found 3–5% of networks block all UDP;
  browsers race or fall back to TCP.
- RFC 9460 HTTPS records can advertise h3 before the first connection; browser support varies
  (sources disagree on Chrome defaults) — kept hedged on the page.
- Google QUIC paper (SIGCOMM 2017): search latency -8.0% desktop, -3.6% mobile; YouTube
  rebuffers -18.0% desktop, -15.3% mobile.
  https://research.google/pubs/the-quic-transport-protocol-design-and-internet-scale-deployment/
- Cloudflare Radar 2025: HTTP/3 ~21%, HTTP/2 ~50% of requests (via secondary summary of the
  report; primary chart not reachable from the sandbox).
- nginx `ssl_early_data` default off. https://nginx.org/en/docs/http/ngx_http_ssl_module.html
- Let's Encrypt ended OCSP on 6 Aug 2025 (not used on the page; context for revocation costs).

### Model numbers used on the page (seed 42, checked headlessly with esbuild bundles)

- Slow-start sim defaults (100 KB, 150 ms, 100 Mbit/s, initcwnd 10, 0% loss): 3 rounds
  (10, 20, 39 packets), 455 ms; 10x bandwidth 450 ms; half RTT 230 ms; naive 8 ms. 2% loss:
  6 rounds, 900 ms. 1 MB: 7 rounds, 1.06 s (1.05 s at 1 Gbit/s). 1 MB at 1% loss: 6.45 s.
- HOL sim defaults (12 files x 30 KB, 100 ms, 2% loss): HTTP/1.1 600 ms (avg 375 ms), HTTP/2
  2.1 s (avg 1.13 s), HTTP/3 2.1 s (avg 1.13 s). At 0% loss: 393 / 550 / 550 ms. HTTP/2 vs HTTP/3
  completion times stay close across loss rates in this model; the gap to HTTP/1.1 comes from six
  congestion windows.
- Waterfall sim defaults (150 ms, HTTP/2, no CDN, no preconnect, first visit): first byte 540 ms,
  render 990 ms, font 1.15 s, API 1.76 s, all 1.78 s, 4 connections. HTTP/1.1: render 1.14 s,
  all 2.06 s, 11 connections. HTTP/3: render 840 ms, all 1.48 s. Preconnect: API 1.42 s. CDN:
  render 360 ms, all 760 ms. Repeat visit: render 650 ms, all 1.08 s (HTTP/3 repeat: 482 ms).
- latency_budget.py: 30 KB uncacheable page, 150 ms: direct 692 ms, via 20 ms edge 322 ms.

### Measurements

- The sandbox on 2026-10-22 had no outside DNS and no direct sockets, so the by_hand, probe and
  curl outputs on the page are the 2026-10-18 runs from a network in India. The files were
  re-run here against local targets (a local TLS server for by_hand; IP literals and `.invalid`
  for probe) to confirm they still run. Note: in the sandbox, 10.255.255.1 answers (a proxy).

## Fresher read (2026-11-07, rewrite under the November standard)

Rewrite: added Part 1 "Understand it" (the question, one running example, a new mental-model
diagram `MentalModel.astro`, seven building blocks, "If you stop here"), moved the critical-path
figure into "Going deeper", and gave every Part 2 term a plain explanation before use. Page went
from 46 to 63 min read; Part 1 is about 2,900 words (13 min).

Running example: browser in Mumbai, server 150 ms round trip away (between the measured ~113 ms to
London and ~187 ms to N. Virginia, cloudping, October 2026), 40 ms DNS (the 39.7 ms by_hand run),
50 ms of server work, 100 KB HTML: DNS 40 + TCP 150 + TLS 150 + request 150 + server 50 + two more
data rounds 300 = 840 ms (latency_budget.py prints 841 ms; the extra 0.8 ms is size ÷ bandwidth).

Building blocks added: a protocol; a round trip (with the light-in-fibre floor); an IP address and
DNS (resolver, TTL, IPv4/IPv6); packets and a connection, TCP (handshake, ACKs); encryption and TLS
(key, certificate); bandwidth, bits and bytes (0.8 ms arithmetic, latency, throughput); a cache.

What the fresher read flagged and how it was fixed:
- Opening question assumed DNS/TCP/TLS ("You already know the order"): replaced with a question in
  user words and a plain answer on the first screen.
- Step 5 ("sends only 14 KB") had no reason: added the plain why (the sender does not know what the
  path can carry; ACKs prove it coped).
- The 40 ms DNS figure had no origin: tied to the measured 39.7 ms lookup.
- Unexplained in Part 2, now explained before use: critical path, CDN and origin (in the Going
  deeper question, full four steps in the CDN section), TTFB and where DevTools is, SYN/ACK flags and
  headers, key exchange and key share (toy 5/23 example), the HTTP versions, transport, UDP, session
  ticket, 0-RTT, replay, nginx and `ssl_early_data`, `Alt-Svc`, HTTPS DNS record, racing, root/TLD
  servers, in flight, congestion window (four steps), router queue, authentication tag, keep-alive,
  "cold" connection, Chromium, multiplexing, connection pool, top-level site (now defined before the
  pools figure so the caption is readable), client certificate, CORS, preconnect (at first use),
  buffer, waterfall, first render, parsed, ETag, `s-maxage`, back/forward cache, WebSocket, jQuery,
  anycast, kernel, middleboxes, HSTS, threads, hosts file, MSS/INITCWND, socket, SNI, ALPN, chunked
  bodies, uptime monitors, certificate chain.
- Clash: "frames" meant both link frames and HTTP/2 frames; the link sense was reworded.
- Numbers without origin: BDP worked once (10,000,000 × 0.15 bits), "seven doublings" shown as
  10 × 2^7, "375 ms per 75 ms" shown as 5 × 75, 650/200 ms in the handshake figure split into
  round trips plus server work, "1 MB over six seconds at 1% loss" labelled as the sim's result.
- Added "read it like this" paragraphs after `latency_budget` (mapping `fetch_ms` to the five
  steps: 40 + 300 + 150 + 50 + 300 + 0.8 = 841) and `by_hand`.

Sources dropped for the 2020 rule (and replacements):
- Belshe 2010 bandwidth/RTT measurement: removed; the page's own latency-budget table shows the
  shape, and Mostafa et al. 2025 stays for the mobile/image nuance.
- Langley et al. SIGCOMM 2017 QUIC gains: removed; HTTP/3's loss-recovery advantage now cited to
  RFC 9002 (2021, packet numbers never reused).
- Cloudflare 2016 TLS record sizing: replaced by the nginx `ssl_buffer_size` docs (smaller buffers
  to reduce time to first byte).
- CDN Planet 2017 initcwnd survey: removed; the initial window is described as a server setting
  (`ip route ... initcwnd`, ip-route(8)) with the 30-packet arithmetic.
- Grigorik, High Performance Browser Networking (2013): removed from Further reading.
- Added RFC 9438 (CUBIC, 2023) for the 70% window cut. Kept RFC 6928, 8305 and 8297 as standards
  still in force. Could not re-check any source online: the sandbox blocks outside hosts.

Second read: no remaining unexplained terms or numbers without origin found.

A student's three-sentence explanation after Part 1 alone: "Before my browser can ask for a page it
has to look up the server's address, open a connection and set up encryption, and each of those is
a message that has to go to the server and come back. If the server is 150 ms away there and back,
those round trips, plus the few more needed because a new connection sends data in small growing
pieces, add up to most of a second, while the line's speed only affects the tiny time to push the
bytes. So pages get faster by having fewer round trips or shorter ones: servers closer to users,
reused connections, caches, and fewer files that wait on each other."

## Reframe and split, 2026-12-01 (standing feedback 17-19)

The page was 65 min and taught slow start, connection pools and head-of-line blocking in Part 2
through ideas a fresher had not met yet. It is now two pages:

- `how-the-web-works` (this page, 58 min): Part 1 opens with the post-office picture and a mapping
  table, then the five steps; Part 2 has a map of where round trips come from, the set-up section
  with a map of all handshake options taught from TCP + TLS 1.2 to 0-RTT (phone-call picture for
  the TCP handshake, the key exchange as numbered steps, TLS 1.2 vs 1.3 side by side, three
  confusions named), DNS cost as three cases, a short plain-words summary of the sub-page, the
  waterfall with a decode table for preconnect / dns-prefetch / preload / 103, caches with a map,
  a fresh/stale/changed timeline and `immutable` vs `no-cache` side by side, and the CDN with a
  branch-office picture, a mapping table and a step-by-step direct vs edge table.
- `how-the-web-works-connections` (new sub-page, 38 min): slow start, BDP, loss (CUBIC vs Reno),
  TLS records, idle reset, connection pools and partitioning, HTTP/1.1 vs 2 vs 3 and head-of-line
  blocking. Research notes in `research/how-the-web-works-connections.md`. `SlowStartSim`,
  `HolSim`, `CongestionWindow` and `ConnectionPools` moved with it; `waterfall-model.ts` now
  defines its own `MSS` instead of importing it.

No new facts on this page. The 690 / 320 ms CDN table is the same sum as before, now one row per
step; `latency_budget.py` prints 692 / 322 ms because it adds size ÷ bandwidth (said on the page).

### Fresher read (2026-12-01)

Read top to bottom as a final-year student. Fixed: `preconnect` used in the Going-deeper question
before it was explained (now a parenthetical); "window" used in the Part 2 map and the sub-page
summary before it was defined on this page (now defined there in plain words); `crossorigin` in the
hints table without a reason (now says fonts use a separate kind of connection); "content hash"
without a definition; the handshake map naming QUIC and 0-RTT before they are taught (the map now
says each name is explained below, in order); `by_hand` output explained as a paragraph (now a
line-by-line table). Second read: list empty.

### Reviewer fixes (2026-12-01, second pass)

Waterfall numbers re-run headlessly from `waterfall-model.ts` (Node 22, type stripping): default
first byte 540, render 990 (HTML + CSS; the model's `firstRender`), font 1,152 (font host 30 ms
away: 990 + 40 DNS + 60 set-up + 32 request = 1,122 first byte, + 30 second round), API 1,760
(1,190 + 40 + 300 + 150 + 80), all 1,782 (img8, the tail). HTTP/1.1: render 1,142, font 1,304,
API 2,062, 11 connections (3 www + 6 img + 1 font + 1 api). HTTP/3: 840 / 972 / 1,460 / 1,482.
Preconnect: 990 / 1,052 / 1,420 / 1,782. CDN: 360 / 522 / 760 / 760. Repeat: 650 / 650 / 1,082.
The sim's HTML is 30 KB (Part 1's is 100 KB); the page now says so. Fixed: first render defined as
HTML + CSS with the font swapping in; images named as the tail; the "75 ms costs 375 ms" line (rows
are 55 ms apart) replaced by "1 ms of RTT costs 5 ms" shown on the 20 and 150 ms rows; "congestion"
explained; a kitchen picture for caches; the critical path built up from one file, two files and a
font host before the full page; repeated "beginners confuse" phrasing varied; resumption and the
`crossorigin` trap each said once; DNS cases, the `immutable` vs `no-cache` table and the `by_hand`
table turned into prose.
