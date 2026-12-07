// Read-through with coalescing: 200 requests miss the same key at the same moment.
//
// Cache-aside code sends 200 identical queries to the database. A read-through cache that
// remembers the load already running for a key sends one, and hands its result to all 200.
//
// Run: node read-through.mjs

const DB_READ_MS = 10; // one database read
const TTL_MS = 3_600_000; // one hour

class FakeDatabase {
  reads = 0;
  price = async (productId) => {
    this.reads += 1;
    await new Promise((resolve) => setTimeout(resolve, DB_READ_MS));
    return 499;
  };
}

/** The app checks the cache, and on a miss reads the database itself. */
async function cacheAsideGet(cache, db, productId) {
  if (cache.has(productId)) return cache.get(productId);
  const value = await db.price(productId);
  cache.set(productId, value);
  return value;
}

/** The app only calls get(). On a miss the cache runs the loader, once per key. */
class ReadThroughCache {
  constructor(loader, ttlMs) {
    this.loader = loader;
    this.ttlMs = ttlMs;
    this.entries = new Map(); // key -> { value, expiresAt }
    this.loading = new Map(); // key -> the load already running for that key
  }
  async get(key) {
    const entry = this.entries.get(key);
    if (entry && entry.expiresAt > performance.now()) return entry.value; // hit
    if (!this.loading.has(key)) { // first miss: start the one load for this key
      const load = this.loader(key)
        .then((value) => {
          this.entries.set(key, { value, expiresAt: performance.now() + this.ttlMs });
          return value;
        })
        .finally(() => this.loading.delete(key));
      this.loading.set(key, load);
    }
    return this.loading.get(key); // every miss waits for that same load
  }
}

let db = new FakeDatabase();
const cache = new Map();
await Promise.all(Array.from({ length: 200 }, () => cacheAsideGet(cache, db, 42)));
console.log(`cache-aside:  200 requests, ${db.reads} database reads`);

db = new FakeDatabase();
const readThrough = new ReadThroughCache(db.price, TTL_MS);
await Promise.all(Array.from({ length: 200 }, () => readThrough.get(42)));
console.log(`read-through: 200 requests, ${db.reads} database read`);

await readThrough.get(42);
console.log(`one more request a moment later: ${db.reads} database read in total (a hit)`);
