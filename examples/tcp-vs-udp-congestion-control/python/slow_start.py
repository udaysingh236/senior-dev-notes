"""How many round trips does a response need: on a new (cold) connection, and on a warm one?

Same input, two settings. A cold connection starts with a window of 10 segments and doubles it
every round trip (slow start). A warm connection already has a window as large as the pipe
(the bandwidth-delay product), so it sends at full speed from the first round trip.
No network needed: this is the arithmetic the page walks through, done for many sizes at once.
"""

import math

MSS = 1460  # bytes of data in one segment
INITIAL_WINDOW = 10  # segments, RFC 6928


def pipe_segments(bandwidth_bits: float, rtt_s: float) -> float:
    """The bandwidth-delay product: how many segments fit in the pipe during one round trip."""
    return bandwidth_bits / 8 * rtt_s / MSS


def round_trips(size_bytes: int, bandwidth_bits: float, rtt_s: float, warm: bool) -> int:
    """Round trips to send the response. Cold: 10, 20, 40, ... segments. Warm: a full pipe."""
    segments = math.ceil(size_bytes / MSS)
    pipe = pipe_segments(bandwidth_bits, rtt_s)
    window = pipe if warm else INITIAL_WINDOW
    sent, rounds = 0.0, 0
    while sent < segments:
        sent += min(window, pipe)  # the link cannot carry more than one pipe per round trip
        window *= 2  # every segment acknowledged adds one segment: the window doubles
        rounds += 1
    return rounds


def mathis_mbit(loss: float, rtt_s: float) -> float:
    """Long-run rate of a loss-based TCP: (MSS / RTT) x 1.22 / sqrt(loss), in Mbit/s."""
    return MSS / rtt_s * 1.22 / math.sqrt(loss) * 8 / 1_000_000


if __name__ == "__main__":
    rtt = 0.100  # 100 ms round trip
    print("100 ms round trip. Round trips to send the response (handshakes not counted):")
    print(f"{'':>8} | {'50 Mbit/s link':^14} | {'1 Gbit/s link':^14}")
    print(f"{'size':>8} | {'cold':>6} {'warm':>6} | {'cold':>6} {'warm':>6}")
    for size in (14_600, 100_000, 1_000_000, 10_000_000):
        row = [round_trips(size, bw, rtt, warm) for bw in (50e6, 1e9) for warm in (False, True)]
        print(f"{size // 1000:>5} KB | {row[0]:>6} {row[1]:>6} | {row[2]:>6} {row[3]:>6}")

    print("\nLong-run rate under random loss (Mathis), whatever the link speed:")
    for loss in (0.01, 0.001):
        for rtt_ms in (100, 50):
            rate = mathis_mbit(loss, rtt_ms / 1000)
            print(f"  loss {loss:.1%}, round trip {rtt_ms:>3} ms: {rate:5.1f} Mbit/s")
