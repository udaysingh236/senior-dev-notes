"""How one response crosses an open TCP connection, round trip by round trip.

Prints the state tables behind the Slow Start, Connection Reuse and Head-of-Line Blocking page:
slow start for three response sizes, the same response with two initial windows, a lost packet
under two congestion control rules, two TLS record sizes, and a reused connection after an idle
gap with the Linux idle reset on and off. Arithmetic only, no network needed.

The loss model is simplified in the same way as the page's simulation: after a loss the window is
cut once, then grows by one packet per round trip. Real CUBIC grows along a curve, not a line.

Run: python slow_start.py
"""

import math

MSS = 1460  # bytes of data in one TCP packet
RTT = 150  # ms, the running example: Mumbai to a server on another continent


def packets_for(size_bytes: int) -> int:
    return math.ceil(size_bytes / MSS)


def send(packets: int, window: int, lose_in_round: int | None = None, cut: float = 0.7) -> list[dict]:
    """Send `packets` starting from `window`, one round trip per round.

    The window doubles after every round with no loss (slow start). A round with a lost packet
    cuts the window to `cut` of its size and ends slow start: from then on it grows by one packet
    a round. The lost packet is sent again in the next round.
    """
    rows, delivered, slow_start, rnd = [], 0, True, 0
    while delivered < packets:
        rnd += 1
        sent = min(window, packets - delivered)
        lost = 1 if rnd == lose_in_round else 0
        delivered += sent - lost
        rows.append({"round": rnd, "window": window, "sent": sent, "lost": lost,
                     "delivered": delivered, "left": packets - delivered,
                     "arrives_ms": (rnd - 1) * RTT})  # after the first byte
        if lost:
            window, slow_start = max(2, math.floor(window * cut)), False
        elif slow_start:
            window *= 2
        else:
            window += 1
    return rows


def show(title: str, rows: list[dict]) -> None:
    print(title)
    print("  round  window  sent  lost  delivered  left  arrives after first byte")
    for r in rows:
        print(f"  {r['round']:>5}  {r['window']:>6}  {r['sent']:>4}  {r['lost']:>4}  "
              f"{r['delivered']:>9}  {r['left']:>4}  {r['arrives_ms']:>5} ms")
    print()


def idle_window(window: int, idle_ms: int, rto_ms: int, initcwnd: int = 10) -> int:
    """Linux with tcp_slow_start_after_idle=1: halve the window for every full RTO of silence,
    but never below the initial window."""
    restart = min(initcwnd, window)
    idle = idle_ms
    while idle - rto_ms > 0 and window > restart:
        idle -= rto_ms
        window //= 2
    return max(window, restart)


def usable_after_round_one(record_bytes: int, window: int = 10) -> int:
    """Bytes the browser can use after the first round: only whole TLS records can be checked."""
    arrived = window * MSS
    return (arrived // record_bytes) * record_bytes


if __name__ == "__main__":
    print(f"Window starts at 10 packets of {MSS} bytes, round trip {RTT} ms\n")
    for kb in (10, 30, 100):
        n = packets_for(kb * 1000)
        show(f"{kb} KB response = {n} packets", send(n, 10))

    n = packets_for(100_000)
    print("Same 100 KB, two initial windows:")
    for start in (10, 30):
        rows = send(n, start)
        print(f"  initial window {start:>2}: {' + '.join(str(r['sent']) for r in rows)} packets, "
              f"{len(rows)} rounds, last byte {rows[-1]['arrives_ms']} ms after the first")
    print()

    show("100 KB, one packet lost in round 2, window cut to 70% (CUBIC)", send(n, 10, 2, 0.7))
    show("100 KB, one packet lost in round 2, window cut to 50% (Reno)", send(n, 10, 2, 0.5))

    print("First round carries 10 packets = 14,600 bytes. Usable at once, by TLS record size:")
    for record in (16_384, 4_096):
        print(f"  {record:>6}-byte records: {usable_after_round_one(record):>6} bytes usable")
    print()

    rto = RTT + 200  # Linux: about the round trip plus a 200 ms minimum
    print(f"A warm connection (window 80) sits idle for 2,000 ms; RTO about {rto} ms")
    for setting in (1, 0):
        w = idle_window(80, 2000, rto) if setting else 80
        rows = send(n, w)
        print(f"  tcp_slow_start_after_idle = {setting}: window {w:>2}, the next 100 KB takes "
              f"{len(rows)} round(s): {' + '.join(str(r['sent']) for r in rows)} packets")
