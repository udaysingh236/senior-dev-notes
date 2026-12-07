"""The toy pool from Part 1, small enough to follow by hand.

Three backends, A, B and C. A and B need 2 s of work per request; C needs 2, 3 or 6 s depending
on the scenario. Each backend works on one request at a time; the rest wait in its line.
One request arrives at the start of every second. Each row shows, right after that second's
request was sent, how many requests each backend holds (working plus waiting).

Rules:
  round robin   A, B, C, A, B, C, ...
  fewest        the backend holding the fewest requests right now
Ties go to the tied backends in turn, as nginx's least_conn does.

Run: python tiny.py
"""

NAMES = "ABC"


def run(rule: str, work: list[int], seconds: int = 60, show: int = 12) -> None:
    free_at = [0, 0, 0]  # when each backend finishes everything it holds
    finishes: list[list[int]] = [[], [], []]  # finish time of each request it holds
    turn, waits, sent = 0, [], [0, 0, 0]
    print(f"\n{rule}; seconds of work per request: A {work[0]}, B {work[1]}, C {work[2]}")
    print("  second  request  to   holding A  B  C   answered after")
    for t in range(seconds):
        finishes = [[f for f in fs if f > t] for fs in finishes]  # finished requests leave
        holding = [len(fs) for fs in finishes]
        if rule == "round robin":
            pick = t % 3
        else:
            tied = [i for i in range(3) if holding[i] == min(holding)]
            pick = next((i for i in tied if i >= turn), tied[0])  # ties in turn
            turn = (pick + 1) % 3
        free_at[pick] = max(t, free_at[pick]) + work[pick]
        finishes[pick].append(free_at[pick])
        waits.append(free_at[pick] - t)
        sent[pick] += 1
        holding = [len(fs) for fs in finishes]
        if t < show or t == seconds - 1:
            print(f"  {t:>6}  r{t + 1:<6}  {NAMES[pick]}           "
                  f"{holding[0]:>2} {holding[1]:>2} {holding[2]:>2}   {waits[-1]:>3} s")
        elif t == show:
            print("     ...")
    print(f"  after {seconds} requests: slowest answer {max(waits)} s, "
          f"sent to A/B/C: {sent[0]}/{sent[1]}/{sent[2]}")


run("round robin", [2, 2, 2], show=6)
run("round robin", [2, 2, 3], show=6)
run("round robin", [2, 2, 6])
run("fewest", [2, 2, 6])
