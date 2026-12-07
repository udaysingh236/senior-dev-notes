"""Part 1's stock server, second by second: does a half-speed slowdown heal or tip into a retry loop?

The setup from the page: 70 new requests a second, arriving evenly; one server that finishes 100 a
second (50 during the slowdown), first come first served; callers give up on an attempt after 1 s,
up to 3 retries. A given-up attempt stays in the line, and the server still spends its 10 ms on
it. No randomness, so every run prints the same table.

Three caller rules, as in Part 1's scenarios 3, 4 and 5:
  at once  - retry the moment the caller gives up
  backoff  - wait 0.1 s, 0.2 s, 0.4 s before retries 1, 2, 3
  budget   - retry at once, but only while a 10% retry budget has a token (size 10, starts full,
             +0.1 per new request, -1 per retry); a request refused a retry fails at once

Run: python3 slowdown.py
"""

from __future__ import annotations

from collections import deque

LOAD, CAPACITY, TIMEOUT_MS, RETRIES, SECONDS = 70, 100, 1000, 3, 12


def run(slowdown_s: float, rule: str = "at once", retries: int = RETRIES) -> list[dict]:
    line: deque[dict] = deque()        # attempts waiting for the server, oldest first
    waiting: deque[dict] = deque()     # attempts whose caller may still be waiting, oldest first
    later: list[tuple[int, dict]] = []  # retries waiting out their backoff: (send at, request)
    tokens = 10.0
    credit = 0.0
    next_arrival = 0.0
    rows: list[dict] = []
    cur: dict = {}
    for t in range(SECONDS * 1000):    # 1 ms steps
        if t % 1000 == 0:
            cur = {"second": t // 1000, "new": 0, "retries": 0, "useful": 0, "wasted": 0, "refused": 0}
            rows.append(cur)

        def send(req: dict, is_retry: bool) -> None:
            req["tries"] += 1
            a = {"req": req, "sent": t, "answered": False, "gave_up": False}
            line.append(a)
            waiting.append(a)
            cur["retries" if is_retry else "new"] += 1

        while next_arrival <= t:                       # an open system: new requests keep coming
            tokens = min(10.0, tokens + 0.1)
            send({"tries": 0}, False)
            next_arrival += 1000 / LOAD
        for item in [x for x in later if x[0] <= t]:   # backoff over: send the retry
            later.remove(item)
            send(item[1], True)

        speed = CAPACITY / 2 if t < slowdown_s * 1000 else CAPACITY
        credit += speed / 1000
        while credit >= 1 and line:                    # the server works through the line in order
            credit -= 1
            a = line.popleft()
            if a["gave_up"]:
                cur["wasted"] += 1                     # an answer nobody reads
            else:
                a["answered"] = True
                cur["useful"] += 1
        if not line:
            credit = min(credit, 1)

        while waiting and (waiting[0]["answered"] or waiting[0]["sent"] + TIMEOUT_MS <= t):
            a = waiting.popleft()
            if a["answered"]:
                continue
            a["gave_up"] = True                        # the caller stops waiting
            if a["req"]["tries"] > retries:
                continue                               # out of retries: the request fails
            if rule == "backoff":
                later.append((t + 100 * 2 ** (a["req"]["tries"] - 1), a["req"]))
            elif rule == "budget":
                if tokens >= 1:
                    tokens -= 1
                    send(a["req"], True)
                else:
                    cur["refused"] += 1                # fails at once, adds no load
            else:
                send(a["req"], True)                   # sends the request again at once
        cur["line"] = len(line)
        cur["speed"] = speed
    return rows


def show(slowdown_s: float, rule: str = "at once") -> None:
    print(f"\n{slowdown_s:g} s at half speed, retry {rule}")
    print("second  speed  new  retries  finished (wasted)  line at end  new request waits  refused")
    for r in run(slowdown_s, rule):
        fin = r["useful"] + r["wasted"]
        wait = r["line"] / r["speed"]
        print(f"{r['second']:>2}-{r['second'] + 1:<3} {'half' if r['speed'] < CAPACITY else 'full':>5}"
              f" {r['new']:>4} {r['retries']:>8} {fin:>9} ({r['wasted']:>3}) {r['line']:>12}"
              f" {wait:>16.2f} s {r['refused']:>8}")


if __name__ == "__main__":
    show(6)               # scenario 3
    show(6, "backoff")    # scenario 4
    show(6, "budget")     # scenario 5
    show(3)               # heals: no caller ever waits a full second
    show(4)               # tips: the first callers give up at about 3 s
