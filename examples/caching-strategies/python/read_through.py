"""Read-through with coalescing: 200 requests miss the same key at the same moment.

Cache-aside code sends 200 identical queries to the database. A read-through cache that
remembers the load already running for a key sends one, and hands its result to all 200.

Run: python read_through.py
"""
import asyncio
import time

DB_READ_S = 0.010  # one database read: 10 ms
TTL_S = 3600  # one hour


class FakeDatabase:
    def __init__(self) -> None:
        self.reads = 0

    async def price(self, product_id: int) -> int:
        self.reads += 1
        await asyncio.sleep(DB_READ_S)
        return 499


async def cache_aside_get(cache: dict, db: FakeDatabase, product_id: int) -> int:
    """The app checks the cache, and on a miss reads the database itself."""
    if product_id in cache:
        return cache[product_id]
    value = await db.price(product_id)
    cache[product_id] = value
    return value


class ReadThroughCache:
    """The app only calls get(). On a miss the cache runs the loader, once per key."""

    def __init__(self, loader, ttl_s: float) -> None:
        self.loader, self.ttl_s = loader, ttl_s
        self.entries: dict = {}  # key -> (value, expires_at)
        self.loading: dict = {}  # key -> the load already running for that key

    async def get(self, key):
        entry = self.entries.get(key)
        if entry and entry[1] > time.monotonic():
            return entry[0]  # hit
        if key not in self.loading:  # first miss: start the one load for this key
            self.loading[key] = asyncio.ensure_future(self._load(key))
        return await self.loading[key]  # every miss waits for that same load

    async def _load(self, key):
        try:
            value = await self.loader(key)
            self.entries[key] = (value, time.monotonic() + self.ttl_s)
            return value
        finally:
            del self.loading[key]


async def main() -> None:
    db = FakeDatabase()
    cache: dict = {}
    await asyncio.gather(*(cache_aside_get(cache, db, 42) for _ in range(200)))
    print(f"cache-aside:  200 requests, {db.reads} database reads")

    db = FakeDatabase()
    read_through = ReadThroughCache(db.price, TTL_S)
    await asyncio.gather(*(read_through.get(42) for _ in range(200)))
    print(f"read-through: 200 requests, {db.reads} database read")

    await read_through.get(42)
    print(f"one more request a moment later: {db.reads} database read in total (a hit)")


if __name__ == "__main__":
    asyncio.run(main())
