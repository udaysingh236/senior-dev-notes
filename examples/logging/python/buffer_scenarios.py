"""The buffer scenarios from the page, second by second.

Setup: a buffer that holds 10 lines. Every second, 5 requests each write 1 line. The log store
normally takes up to 8 lines a second, but stops completely for some seconds. Each second, the
store first takes what it can from the buffer, then the new lines arrive.

When the buffer is full the service either drops the new line (and counts it) or makes the
request wait until there is room. Run both on the same input.

Run: python3 buffer_scenarios.py   (standard library only, Python 3.11+)
"""
from collections import deque

BUFFER = 10
WRITES_PER_S = 5
STORE_PER_S = 8


def run(stopped: set[int], mode: str, seconds: int = 8) -> None:
    buffer = 0
    dropped = 0
    waiting: deque[int] = deque()  # arrival second of each request waiting for room
    print(f"  {'s':>2} {'store takes':>11} {'buffer':>6} {'dropped':>7} {'waiting':>7}  waited")
    for s in range(1, seconds + 1):
        took = 0 if s in stopped else min(buffer, STORE_PER_S)
        buffer -= took
        waited = []
        if mode == "wait":
            waiting.extend([s] * WRITES_PER_S)
            while waiting and buffer < BUFFER:
                arrived = waiting.popleft()
                if arrived < s:
                    waited.append(s - arrived)
                buffer += 1
        else:
            room = BUFFER - buffer
            kept = min(room, WRITES_PER_S)
            buffer += kept
            dropped += WRITES_PER_S - kept
        note = ", ".join(f"{w} s" for w in waited) if waited else ""
        print(f"  {s:>2} {took:>11} {buffer:>6} {dropped:>7} {len(waiting):>7}  {note}")


if __name__ == "__main__":
    print("Scenario 1: the store never stops")
    run(set(), "drop")
    print("\nScenario 2: the store stops for 1 second (second 2)")
    run({2}, "drop")
    print("\nScenario 3: the store stops for 3 seconds (seconds 2-4), drop when full")
    run({2, 3, 4}, "drop")
    print("\nScenario 3 again, wait when full")
    run({2, 3, 4}, "wait")
