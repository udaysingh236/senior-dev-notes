# Research notes: TCP flow and congestion control

Track: `networking` · Slug: `tcp-vs-udp-congestion-control` · Order: 3 (sidebar 2.5) · Post #: new ·
Created: 2026-12-01 as a sub-page of `tcp-vs-udp` (style guide, standing feedback 19)

The facts and sources for flow and congestion control were researched for the parent page; see
`research/tcp-vs-udp.md` ("Flow and congestion control", "Rewrite to the owner's standard" and the
sim checks). This file records what is new for the sub-page.

## New or re-checked facts, 2026-12-01

- Linux `tcp_rmem`: min 4096, default 131072 ("gives an initial window of 65535"), max between
  131072 and 32 MB depending on RAM; `SO_RCVBUF` turns off auto-tuning for that socket. Read on
  the Linux 6.18 container: `4096 131072 33554432`. https://docs.kernel.org/networking/ip-sysctl.html
- `tcp_congestion_control`: no fixed default in the docs (kernel build config); RFC 9438 states
  CUBIC is the default in Linux, Windows and Apple stacks. The container reads `bbr`.
- `tcp_slow_start_after_idle`: default 1, RFC 2861 behaviour, measured against the current RTO.
- BBR: draft-ietf-ccwg-bbr-07 (2 November 2026), specifies BBRv3, intended Experimental. Model:
  max delivery rate (windowed max) and min RTT over 10 s; pacing rate with gain; tolerates up to 2%
  loss per round while probing, aims to work with average loss up to about 1%; claims higher
  throughput than Reno/CUBIC on shallow-buffer or randomly lossy paths.
  https://datatracker.ietf.org/doc/draft-ietf-ccwg-bbr/
- CUBIC recovery table checked by hand: K = cube root of (100 × 0.3 ÷ 0.4) = 4.22 s;
  W(2) = 95.6, W(6) = 102.3, W(8) = 121.7. Reno: 50 + 10 per second (one segment per 0.1 s).
- Mathis at 50 ms, 1%: 2.8 Mbit/s; 0.1%: 9.0 Mbit/s (calculator output).
- Sim link-alone time for 1 MB at 50 Mbit/s and 100 ms is 260 ms (1,000,000 bytes, not 1 MiB); the
  parent page had said "264 / 8.2 million bits"; corrected.

## Calculator runs (Python 3.13, Node 22, Linux 6.18, 2026-12-01)

Cold vs warm round trips, 100 ms: 14.6 KB 1/1/1/1; 100 KB 3/1/3/1; 1 MB 7/2/7/1; 10 MB 21/17/10/1
(cold 50, warm 50, cold 1 Gbit/s, warm 1 Gbit/s). Python and Node identical.

## Teaching plan (standing feedback 17)

Picture: lorries to a warehouse you cannot see (shelf space = receive window, guess about the roads
= congestion window, junction queue = router). One setup: RTT 100 ms, receiver room 40, road 30 per
round trip, router line 10, start at 10. Scenarios: 8-segment reply; 60 segments cold vs warm;
going over the edge (first saved by flow control, then with room 200 a drop of 40 and a halving);
receiver stops reading. Part 2 order: receive window → slow start → Reno → CUBIC → idle restart →
HyStart and BBR, with a one-line way to remember each at the end.

## Fresher read, 2026-12-01

Found and fixed: IETF and RFC undefined where RFC 8085 first appears; socket option undefined at
`SO_RCVBUF`; "easy to follow" (banned word) in the setup; link-alone time arithmetic. Open items:
none.

### Reviewer fixes, 2026-12-02

Traced `cwnd-model.ts` by hand at its defaults (pipe 428 segments, queue 428, RTO 300 ms, 685
segments): cold rounds 10, 20, 40, 80, 160, 320 then 55 → 600 + 55/428 × 100 (12.9) + 100 = 713 ms;
window ends at 640 (doubled after round 6, not grown in the app-limited round 7); warm 640/428 × 100
(149.5) + 45/428 × 100 (10.5) + 100 = 260 ms; idle 1,000 ms halves three times to 80, then
80 + 160 + 320 in 300 ms and 125/428 × 100 (29.2) + 100 → 429 ms. Request timeline: 200 + 200 +
39/428 × 100 (9.1) + 100 = 509 ms. CUBIC K = cube root of 75 ≈ 4.22 s. RFC 7323: the window in a
SYN is never scaled, so a 128 KB default buffer advertises 65,535 first. Added diagrams: slow-start
bars, Reno vs CUBIC sawtooth, delay rising before loss (checked light and dark at about 300 px).
Cut the Reno/CUBIC/BBR comparison table (third description). Open items: none.
