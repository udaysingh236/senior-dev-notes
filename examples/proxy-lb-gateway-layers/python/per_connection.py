"""Layer 4 vs layer 7 balancing on the same traffic.

Six backends, each finishing one request in 10 ms (100 a second). Clients each hold one
long-lived connection and send 60 requests a second on it for 10 seconds. We count how many
requests each backend gets and how long the slowest requests wait.
Run: python3 per_connection.py   (Python 3.11+, standard library only)
"""
import itertools

BACKENDS = 6
SERVICE_MS = 10.0      # one request takes 10 ms, so a backend finishes 100 a second
RATE = 60              # requests a second on each connection
SECONDS = 10


def traffic(connections: int) -> list[tuple[float, int]]:
    """Every request as (arrival time in ms, connection number), evenly spaced per connection."""
    gap = 1000 / RATE
    return sorted((c * 3.7 + i * gap, c) for c in range(connections) for i in range(RATE * SECONDS))


def run(connections: int, mode: str, slow: int = 1) -> None:
    finish_times = [[] for _ in range(BACKENDS)]   # when each backend's requests finish
    free_at = [0.0] * BACKENDS                       # when each backend runs out of work
    turn = itertools.cycle(range(BACKENDS))
    backend_of_conn: dict[int, int] = {}
    waits = []
    for t, conn in traffic(connections):
        if mode == "L4":                 # one choice per connection, made when it opens
            if conn not in backend_of_conn:
                backend_of_conn[conn] = next(turn)
            b = backend_of_conn[conn]
        elif mode == "L7 round robin":   # one choice per request, in turn
            b = next(turn)
        else:                            # L7 least outstanding: fewest unanswered right now
            first = next(turn)           # ties go to whoever is next in turn
            order = [(first + k) % BACKENDS for k in range(BACKENDS)]
            b = min(order, key=lambda i: sum(1 for f in finish_times[i] if f > t))
        service = SERVICE_MS * (slow if b == 0 else 1)   # backend 1 may be slower
        start = max(t, free_at[b])       # wait in that backend's queue if it is busy
        free_at[b] = start + service
        finish_times[b].append(free_at[b])
        waits.append(free_at[b] - t)
    counts = [len(f) for f in finish_times]
    p95 = sorted(waits)[int(len(waits) * 0.95)]
    per_second = [c // SECONDS for c in counts]
    print(f"  {mode:<22} requests/s per backend {per_second}  p95 {p95:,.0f} ms")


print("A. 4 connections, 6 backends")
run(4, "L4")
run(4, "L7 round robin")
print("B. 8 connections, 6 backends")
run(8, "L4")
run(8, "L7 round robin")
print("C. 4 connections, backend 1 three times slower")
run(4, "L7 round robin", slow=3)
run(4, "L7 least outstanding", slow=3)
