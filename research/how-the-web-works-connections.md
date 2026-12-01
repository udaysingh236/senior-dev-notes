# Research notes: Slow Start, Connection Reuse and Head-of-Line Blocking

Sub-page of `how-the-web-works`, split out on 2026-12-01 (standing feedback 19). The facts and
sources below were gathered for the parent page (see `research/how-the-web-works.md`, sections
"Rewrite, 2026-10-22" and "Fresher read, 2026-11-07") and moved here with the sections that use them.

## Key facts, with sources

- Initial window 10 packets: RFC 6928 (2013, still the current specification).
- CUBIC is the Linux default and cuts the window to 70% on loss (beta 0.7): RFC 9438 (2023). Reno
  halves it.
- Linux minimum RTO 200 ms; `tcp_slow_start_after_idle` default 1 (RFC 2861 behaviour): after idle
  longer than the RTO the window is halved per RTO of idleness, not below the restart window
  (min(initcwnd, cwnd)). https://www.kernel.org/doc/html/latest/networking/ip-sysctl.html, tcp(7).
  Checked here: `sysctl net.ipv4.tcp_slow_start_after_idle` prints `= 1` (2026-12-01).
- `initcwnd` is a route option: ip-route(8). https://man7.org/linux/man-pages/man8/ip-route.8.html
- nginx writes 16 KB TLS records by default; docs suggest a smaller `ssl_buffer_size` to reduce
  time to first byte. https://nginx.org/en/docs/http/ngx_http_ssl_module.html#ssl_buffer_size
- Chromium: 6 sockets per host for HTTP/1.1 pools (client_socket_pool_manager.cc, read Oct 2026).
- HTTP/2 coalescing: certificate covers the name; browsers also want the same IP. RFC 9113 §9.1.1.
- Fonts are fetched in anonymous CORS mode, so preconnect needs `crossorigin` (web.dev).
- HTTP cache partitioning: Chrome 86 (2020), Firefox 85 (2021). Chromium network state
  partitioning (Intent to Ship, 2022): connections, DNS cache, TLS resumption keyed by top-level site.
- Stenberg, HTTP/3 explained: at about 2% loss HTTP/1.1 users tend to do better than HTTP/2 users.
- QUIC never reuses packet numbers, so retransmission ambiguity is gone: RFC 9002 (2021).
- Cloudflare Radar 2025: HTTP/3 about 21%, HTTP/2 about 50% of requests.
- History, labelled as such on the page: the 1986 congestion collapse and Jacobson and Karels,
  "Congestion Avoidance and Control" (1988), which introduced slow start.
  https://ee.lbl.gov/papers/congavoid.pdf

## Model numbers on the page

- `examples/how-the-web-works-connections/python/slow_start.py` (and the identical JS twin, run
  2026-12-01): 10 KB = 7 packets, 1 round; 30 KB = 21 packets, 10 + 11; 100 KB = 69 packets,
  10 + 20 + 39. Initial window 30: 30 + 39. One loss in round 2: CUBIC 5 rounds (600 ms after the
  first byte), Reno 6 rounds (750 ms), with linear growth after the cut (the sim's simplification,
  said on the page). TLS records: 16 KB -> 0 usable bytes after round 1, 4 KB -> 12,288. Idle 2 s,
  RTO 350 ms: window 80 -> 10 (on) or 80 (off); next 100 KB in 3 rounds vs 1.
- Slow-start sim defaults: 455 ms; 10x bandwidth 450 ms; half RTT 230 ms; 2% loss 6 rounds, 900 ms;
  1 MB at 1% loss 6.45 s. 455 = 75 + 300 + 75 + 4.6 ms of wire time for the last 39 packets at
  100 Mbit/s.
- HOL sim defaults (12 x 30 KB, 100 ms, 2% loss): HTTP/1.1 600 ms, HTTP/2 2.1 s, HTTP/3 2.1 s.

## Misconceptions the page names

- "Slow start is slow": it is the fastest-growing phase; only its start is small.
- "The window is the bandwidth": bandwidth is what the line can carry; the window is what the
  sender dares to send.
- "A speed test shows what a page gets": speed tests run long enough to fill the pipe.
- "Keep-alive means warm": idle reset shrinks the window after a few RTOs.
- "HTTP/3 fixes lossy links": it removes head-of-line blocking, not the single shared window.

## Fresher read (2026-12-01)

Read top to bottom as a final-year student who has read the parent page. Fixed: `preconnect` used
in the Going-deeper question before it was explained; "gets in the way of HTTP/2" with no reason
(now points to the coalescing section); the 685 packets for 1 MB without working; "kernel" used in
the `sysctl` decode without a definition; an unsourced claim in the `net.ipv4` row (removed); the
Python snippet used `math` without importing it; the sim's 455 ms explained without the 5 ms of
wire time worked out. Second read: list empty.

### Reviewer fixes (2026-12-01, second pass)

Fixed: the 151 / 17 ms measurement is now credited to the handshakes (the 577-byte response fit in
one window); the HOL sim is described as set up but cold (window 10), with its defaults (12 x 30 KB,
100 ms, 2% loss) and the 600 ms vs 2.1 s gap worked out (252 packets; 5 vs 3 rounds with no loss;
one window that stops doubling after the first loss); `HolSim.astro` text no longer mentions
handshakes; the slow-start sim's 100 Mbit/s line and request-start clock are stated before the sim;
a sealed-envelope picture for TLS records; `crossorigin` kept once (pools section), 151 / 17 ms once,
"first 14 KB" once in the body; partitioning now links to the main page's explanation instead of
repeating it. The second check-yourself question was replaced by an initial-window question.
