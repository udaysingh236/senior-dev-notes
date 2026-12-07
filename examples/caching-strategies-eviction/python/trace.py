"""Six eviction policies on tiny request sequences, printing the cache after every request.

The page's state tables come from this file. The cache holds 3 keys. Each scenario is a short
string of reads, one letter per key, run through all six policies:

  repeat   A is read again after the cache fills              A B C A D A
  scan     A and B are hot; a batch job reads C X Y Z once     A B A B C X A Y B Z A B
  shift    A was hot earlier; now D, E and F are hot           A A A A B C D E F D E F D E F

Tiny traces show what each policy does step by step. They are too short for the slow parts
(counts fading, a ghost list filling), so averages come from policies.py, not from here.

Run: python trace.py
"""
from collections import OrderedDict, deque

CAPACITY = 3
SCENARIOS = {
    "repeat": ("A B C A D A", ["FIFO", "LRU", "LFU", "W-TinyLFU", "S3-FIFO", "SIEVE"]),
    "scan": ("A B A B C X A Y B Z A B", ["FIFO", "LRU", "LFU", "W-TinyLFU", "S3-FIFO", "SIEVE"]),
    "shift": ("A A A A B C D E F D E F D E F", ["FIFO", "LRU", "LFU", "W-TinyLFU", "S3-FIFO", "SIEVE"]),
}


class Fifo:
    """First in, first out: the key that arrived first leaves first. A hit changes nothing."""

    def __init__(self, capacity: int) -> None:
        self.capacity, self.queue = capacity, deque()

    def access(self, key: str) -> bool:
        if key in self.queue:
            return True
        if len(self.queue) == self.capacity:
            self.queue.popleft()
        self.queue.append(key)
        return False

    def state(self) -> str:
        return " ".join(self.queue)  # oldest arrival first


class Lru:
    """Least recently used: a hit moves the key to the newest end."""

    def __init__(self, capacity: int) -> None:
        self.capacity, self.items = capacity, OrderedDict()

    def access(self, key: str) -> bool:
        if key in self.items:
            self.items.move_to_end(key)
            return True
        if len(self.items) == self.capacity:
            self.items.popitem(last=False)
        self.items[key] = True
        return False

    def state(self) -> str:
        return " ".join(self.items)  # least recently used first


class Lfu:
    """Least frequently used, counts never fade. On a tie, the key that has waited longest goes."""

    def __init__(self, capacity: int) -> None:
        self.capacity, self.count = capacity, {}

    def access(self, key: str) -> bool:
        if key in self.count:
            self.count[key] += 1
            return True
        if len(self.count) == self.capacity:
            victim = min(self.count, key=lambda k: self.count[k])  # first key with the lowest count
            del self.count[victim]
        self.count[key] = 1
        return False

    def state(self) -> str:
        return " ".join(f"{k}:{c}" for k, c in self.count.items())


class Sieve:
    """One FIFO queue, a visited bit per key and a hand that walks from the oldest key."""

    def __init__(self, capacity: int) -> None:
        self.capacity, self.queue, self.visited, self.hand = capacity, [], {}, 0

    def access(self, key: str) -> bool:
        if key in self.visited:
            self.visited[key] = True  # a hit only sets a bit
            return True
        if len(self.queue) == self.capacity:
            while self.visited[self.queue[self.hand]]:  # clear bits until an unvisited key
                self.visited[self.queue[self.hand]] = False
                self.hand = (self.hand + 1) % len(self.queue)
            victim = self.queue.pop(self.hand)  # the hand now points at the next newer key
            del self.visited[victim]
            if self.hand == len(self.queue):
                self.hand = 0  # walked past the newest key: wrap to the oldest
        self.queue.append(key)  # new keys always join at the newest end, not at the hand
        self.visited[key] = False
        return False

    def state(self) -> str:
        # oldest first; * = visited bit set; ^ marks the key the hand points at
        return " ".join(
            ("^" if i == self.hand else "") + k + ("*" if self.visited[k] else "")
            for i, k in enumerate(self.queue)
        )


class S3Fifo:
    """Small queue (1 slot here), main queue (2 slots) and a ghost list of names dropped from small."""

    def __init__(self, capacity: int) -> None:
        self.capacity, self.small_cap = capacity, max(1, capacity // 10)
        self.small, self.main, self.freq = deque(), deque(), {}
        self.ghost, self.ghost_cap = OrderedDict(), capacity - self.small_cap

    def access(self, key: str) -> bool:
        if key in self.freq:
            self.freq[key] = min(self.freq[key] + 1, 3)
            return True
        while len(self.small) + len(self.main) >= self.capacity:
            if len(self.small) >= self.small_cap or not self.main:
                self.evict_small()
            else:
                self.evict_main()
        self.freq[key] = 0
        if key in self.ghost:
            del self.ghost[key]
            self.main.append(key)
        else:
            self.small.append(key)
        return False

    def evict_small(self) -> None:
        key = self.small.popleft()
        if self.freq[key] > 0:
            self.freq[key] = 0
            self.main.append(key)
        else:
            del self.freq[key]
            self.ghost[key] = True
            if len(self.ghost) > self.ghost_cap:
                self.ghost.popitem(last=False)

    def evict_main(self) -> None:
        while True:
            key = self.main.popleft()
            if self.freq[key] > 0:
                self.freq[key] -= 1
                self.main.append(key)
            else:
                del self.freq[key]
                return

    def state(self) -> str:
        small = " ".join(f"{k}:{self.freq[k]}" for k in self.small)
        main = " ".join(f"{k}:{self.freq[k]}" for k in self.main)
        ghost = " ".join(self.ghost)
        return f"small [{small}] main [{main}] ghost [{ghost}]"


class WTinyLfu:
    """A window of 1 key, then a main area of 2 (1 probation, 1 protected). Here an exact count of
    every read stands in for the count-min sketch, so the duel is easy to follow by hand."""

    def __init__(self, capacity: int) -> None:
        self.window, self.probation, self.protected = OrderedDict(), OrderedDict(), OrderedDict()
        self.window_cap, self.main_cap, self.protected_cap = 1, capacity - 1, 1
        self.seen: dict[str, int] = {}
        self.duel = ""

    def access(self, key: str) -> bool:
        self.seen[key] = self.seen.get(key, 0) + 1
        self.duel = ""
        if key in self.window:
            self.window.move_to_end(key)
            return True
        if key in self.protected:
            self.protected.move_to_end(key)
            return True
        if key in self.probation:  # second hit in the main area: promote
            del self.probation[key]
            self.protected[key] = True
            if len(self.protected) > self.protected_cap:
                demoted, _ = self.protected.popitem(last=False)
                self.probation[demoted] = True
            return True
        self.window[key] = True
        if len(self.window) > self.window_cap:
            candidate, _ = self.window.popitem(last=False)
            if len(self.probation) + len(self.protected) < self.main_cap:
                self.probation[candidate] = True
            else:
                area = self.probation if self.probation else self.protected
                victim = next(iter(area))
                c, v = self.seen[candidate], self.seen[victim]
                if c > v:
                    del area[victim]
                    self.probation[candidate] = True
                    self.duel = f"duel {candidate}({c}) vs {victim}({v}): {candidate} in"
                else:
                    self.duel = f"duel {candidate}({c}) vs {victim}({v}): {candidate} out"
        return False

    def state(self) -> str:
        w = " ".join(self.window)
        p = " ".join(self.probation)
        q = " ".join(self.protected)
        return f"window [{w}] probation [{p}] protected [{q}] {self.duel}".rstrip()


POLICIES = {
    "FIFO": Fifo, "LRU": Lru, "LFU": Lfu, "W-TinyLFU": WTinyLfu, "S3-FIFO": S3Fifo, "SIEVE": Sieve,
}


def main() -> None:
    for name, (seq, policies) in SCENARIOS.items():
        keys = seq.split()
        print(f"\n=== {name}: {seq}")
        for policy_name in policies:
            cache, hits = POLICIES[policy_name](CAPACITY), 0
            print(f"  {policy_name}")
            for key in keys:
                hit = cache.access(key)
                hits += hit
                print(f"    {key}  {'hit ' if hit else 'miss'}  {cache.state()}")
            print(f"    hits: {hits} of {len(keys)}")


if __name__ == "__main__":
    main()
