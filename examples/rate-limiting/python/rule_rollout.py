"""A rule change reaching a fleet of limiters, and how to read the limiter's counters.

Run: python3 rule_rollout.py
No dependencies. All numbers are illustrative.
"""

# --- Part 1: the rule store, and four limiters that each keep a cached copy -------------
RULES = {1: 10, 2: 4}      # rule version -> allowed requests per 10-second window
PUBLISHED_AT = 2.5         # the store holds v2 from this second on
# The second at which each limiter next asks the store (its poll), which is when it learns v2.
POLLS_AT = {"L1": 4, "L2": 7, "L3": 3, "L4": 9}


def holds_version(limiter: str, now: float) -> int:
    """A limiter knows v2 only once it has polled after the store was updated."""
    return 2 if POLLS_AT[limiter] <= now and POLLS_AT[limiter] > PUBLISHED_AT else 1


def rollout() -> dict[str, int]:
    """One user sends 1 request a second; the load balancer rotates over L1..L4.
    The counter is shared (one count per user per window), the rule is not."""
    count = 0
    stats = {"allowed": 0, "rejected": 0}
    print("Rule change in flight (v1: 10 per 10 s, v2: 4 per 10 s, shared count):")
    print("  t  limiter  holds  count  verdict")
    for second in range(1, 10):
        limiter = f"L{(second - 1) % 4 + 1}"
        version = holds_version(limiter, second)
        allowed = count < RULES[version]
        print(f"  {second}  {limiter}       v{version}     {count:>3}    {'allowed' if allowed else 'REJECTED'}")
        if allowed:
            count += 1
            stats["allowed"] += 1
        else:
            stats["rejected"] += 1
    print(f"  allowed {stats['allowed']} against a new limit of {RULES[2]}")
    return stats


# --- Part 2: three limiters' counters, same rule, three different stories ---------------
def read_counters(name: str, allowed: int, rejected: int, keys_rejected: int, backend_busy: int) -> None:
    """Share rejected, rejections per rejected key, and a rule-of-thumb reading (ours, illustrative)."""
    share = rejected / (allowed + rejected) * 100
    per_key = rejected / keys_rejected
    if backend_busy >= 85 and share < 5:
        verdict = "too loose: little rejected, backend still overloaded"
    elif share >= 5 and per_key <= 3 and backend_busy < 70:
        verdict = "too strict: many keys turned away, backend has room"
    else:
        verdict = "doing its job: a few keys turned away again and again"
    print(f"  {name}: {share:.1f}% rejected, {per_key:,.1f} per rejected key, backend {backend_busy}% busy -> {verdict}")


if __name__ == "__main__":
    rollout()
    print("\nReading the counters (free plan, /search, one minute):")
    read_counters("A", allowed=9_000, rejected=1_000, keys_rejected=500, backend_busy=40)
    read_counters("B", allowed=9_900, rejected=100, keys_rejected=2, backend_busy=95)
    read_counters("C", allowed=9_000, rejected=1_000, keys_rejected=3, backend_busy=45)
