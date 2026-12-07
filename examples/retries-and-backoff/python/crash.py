"""Part 1's scenario 6: the stock server restarts and loses its line of 120 requests.

All 120 callers see the error at the same moment and send their request again: either after
exactly 0.1 s, or after a random wait between 0 and 1 s. Meanwhile 70 new requests a second keep
arriving. The server is back at full speed (100 a second, first come first served) and callers give
up on an attempt after 1 s. The script counts, over the first 2 s, how many tries arrive, how many
callers give up, and the longest wait.

Run: python3 crash.py
"""

from __future__ import annotations

from collections import deque

from jitter_storm import mulberry32  # the seeded generator the other examples use

LOAD, CAPACITY, TIMEOUT_MS, LOST = 70, 100, 1000, 120


def crash(rule: str) -> dict:
    rand = mulberry32(42)
    if rule == "fixed":
        retry_at = [100] * LOST
    else:
        retry_at = sorted(int(rand() * 1000) for _ in range(LOST))
    line: deque[tuple[int, str]] = deque()  # (sent at, "retry" or "new")
    credit, next_arrival = 0.0, 0.0
    stats = {"retries": 0, "new": 0, "gave_up_retries": 0, "gave_up_new": 0, "longest_wait_ms": 0}
    pending = deque(retry_at)
    for t in range(2000):
        while pending and pending[0] <= t:
            pending.popleft()
            line.append((t, "retry"))
            stats["retries"] += 1
        while next_arrival <= t:
            line.append((t, "new"))
            stats["new"] += 1
            next_arrival += 1000 / LOAD
        credit += CAPACITY / 1000
        while credit >= 1 and line:
            credit -= 1
            sent, kind = line.popleft()
            wait = t - sent
            stats["longest_wait_ms"] = max(stats["longest_wait_ms"], wait)
            if wait >= TIMEOUT_MS:             # its caller gave up before the server got to it
                stats["gave_up_" + ("retries" if kind == "retry" else "new")] += 1
        if not line:
            credit = min(credit, 1)
    return stats


if __name__ == "__main__":
    for rule, label in (("fixed", "each waits exactly 0.1 s"), ("random", "each waits random(0, 1 s)")):
        s = crash(rule)
        print(f"{label}: {s['retries']} retries + {s['new']} new requests arrive in 2 s; "
              f"longest wait {s['longest_wait_ms'] / 1000:.2f} s; "
              f"callers who give up: {s['gave_up_retries']} retries, {s['gave_up_new']} new")
