"""Run all six limiters on the same traffic and print what each one let through.

Every limiter gets the same small setup as the algorithms page: "5 requests per 5 seconds"
for the windows, and a bucket of 5 that refills (or drains) 1 per second for the buckets.
Each limiter starts fresh for each scenario, as a key that has been quiet for a long time.

Run:  python compare.py
"""

from __future__ import annotations

from limiters import (
    GCRA,
    FakeClock,
    FixedWindow,
    LeakyBucketQueue,
    SlidingLog,
    SlidingWindowCounter,
    TokenBucket,
)

LIMIT, WINDOW = 5, 5.0
RATE = LIMIT / WINDOW  # 1 request per second


def make_limiters(clock: FakeClock) -> dict[str, object]:
    # Taught in this order on the page: from the simplest to the cleverest.
    return {
        "fixed window": FixedWindow(LIMIT, WINDOW, clock),
        "sliding log": SlidingLog(LIMIT, WINDOW, clock),
        "sliding counter": SlidingWindowCounter(LIMIT, WINDOW, clock),
        "leaky bucket (queue)": LeakyBucketQueue(LIMIT, RATE, clock),
        "token bucket": TokenBucket(LIMIT, RATE, clock),
        "GCRA": GCRA(LIMIT, RATE, clock),
    }


def peak(times: list[float], span: float) -> int:
    """Most timestamps inside any half-open interval [t, t + span)."""
    times = sorted(times)
    best, start = 0, 0
    for end, t in enumerate(times):
        while t - times[start] >= span - 1e-9:
            start += 1
        best = max(best, end - start + 1)
    return best


SCENARIOS = {
    "1. slow: one every 2 s": [0.0, 2.0, 4.0, 6.0, 8.0],
    "2. a burst that fits: 5 at once": [0.0] * 5,
    "3. a burst that overflows: 8 at once": [0.0] * 8,
    "4. the edge: 5 at 4.9 s, 5 at 5.0 s": [4.9] * 5 + [5.0] * 5,
    "5. 5 at 4.9 s, 5 more at 7.5 s": [4.9] * 5 + [7.5] * 5,
    "6. overload: 3 a second for 20 s": [round(s + i * 0.1, 1) for s in range(20) for i in range(3)],
}


def run(name: str, arrivals: list[float]) -> None:
    clock = FakeClock()
    limiters = make_limiters(clock)
    served: dict[str, list[float]] = {k: [] for k in limiters}  # when each reached the server
    for t in arrivals:
        clock.now = t
        for label, limiter in limiters.items():
            decision = limiter.try_acquire()
            if decision.allowed:
                served[label].append(t + decision.delay)  # the queue sends it later

    print(f"\n{name} ({len(arrivals)} requests)")
    for label, times in served.items():
        rejected = len(arrivals) - len(times)
        if len(arrivals) <= 10:
            at = " ".join(f"{t:g}" for t in times)
            print(f"  {label:<21} {len(times):>2} ok, {rejected} rejected   served at: {at}")
        else:
            print(f"  {label:<21} {len(times):>2} ok   most in any 5 s: {peak(times, 5):>2}   in any 1 s: {peak(times, 1)}")


if __name__ == "__main__":
    for scenario, arrivals in SCENARIOS.items():
        run(scenario, arrivals)
