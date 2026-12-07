// Six eviction policies on tiny request sequences, printing the cache after every request.
//
// The page's state tables come from this file. The cache holds 3 keys. Each scenario is a short
// string of reads, one letter per key, run through all six policies:
//
//   repeat   A is read again after the cache fills              A B C A D A
//   scan     A and B are hot; a batch job reads C X Y Z once     A B A B C X A Y B Z A B
//   shift    A was hot earlier; now D, E and F are hot           A A A A B C D E F D E F D E F
//
// Tiny traces show what each policy does step by step. They are too short for the slow parts
// (counts fading, a ghost list filling), so averages come from policies.mjs, not from here.
//
// Run: node trace.mjs

const CAPACITY = 3;
const SCENARIOS = {
  repeat: ['A B C A D A', ['FIFO', 'LRU', 'LFU', 'W-TinyLFU', 'S3-FIFO', 'SIEVE']],
  scan: ['A B A B C X A Y B Z A B', ['FIFO', 'LRU', 'LFU', 'W-TinyLFU', 'S3-FIFO', 'SIEVE']],
  shift: ['A A A A B C D E F D E F D E F', ['FIFO', 'LRU', 'LFU', 'W-TinyLFU', 'S3-FIFO', 'SIEVE']],
};

const first = (map) => map.keys().next().value;

/** First in, first out: the key that arrived first leaves first. A hit changes nothing. */
class Fifo {
  constructor(capacity) { this.capacity = capacity; this.queue = []; }
  access(key) {
    if (this.queue.includes(key)) return true;
    if (this.queue.length === this.capacity) this.queue.shift();
    this.queue.push(key);
    return false;
  }
  state() { return this.queue.join(' '); } // oldest arrival first
}

/** Least recently used: a hit moves the key to the newest end. */
class Lru {
  constructor(capacity) { this.capacity = capacity; this.items = new Map(); }
  access(key) {
    if (this.items.has(key)) {
      this.items.delete(key);
      this.items.set(key, true);
      return true;
    }
    if (this.items.size === this.capacity) this.items.delete(first(this.items));
    this.items.set(key, true);
    return false;
  }
  state() { return [...this.items.keys()].join(' '); } // least recently used first
}

/** Least frequently used, counts never fade. On a tie, the key that has waited longest goes. */
class Lfu {
  constructor(capacity) { this.capacity = capacity; this.count = new Map(); }
  access(key) {
    if (this.count.has(key)) {
      this.count.set(key, this.count.get(key) + 1);
      return true;
    }
    if (this.count.size === this.capacity) {
      let victim = null;
      for (const [k, c] of this.count) if (victim === null || c < this.count.get(victim)) victim = k;
      this.count.delete(victim); // first key with the lowest count
    }
    this.count.set(key, 1);
    return false;
  }
  state() { return [...this.count].map(([k, c]) => `${k}:${c}`).join(' '); }
}

/** A window of 1 key, then a main area of 2 (1 probation, 1 protected). Here an exact count of
 *  every read stands in for the count-min sketch, so the duel is easy to follow by hand. */
class WTinyLfu {
  constructor(capacity) {
    this.window = new Map(); this.probation = new Map(); this.protected = new Map();
    this.windowCap = 1; this.mainCap = capacity - 1; this.protectedCap = 1;
    this.seen = new Map(); this.duel = '';
  }
  access(key) {
    this.seen.set(key, (this.seen.get(key) ?? 0) + 1);
    this.duel = '';
    if (this.window.has(key)) { this.window.delete(key); this.window.set(key, true); return true; }
    if (this.protected.has(key)) { this.protected.delete(key); this.protected.set(key, true); return true; }
    if (this.probation.has(key)) { // second hit in the main area: promote
      this.probation.delete(key);
      this.protected.set(key, true);
      if (this.protected.size > this.protectedCap) {
        const demoted = first(this.protected);
        this.protected.delete(demoted);
        this.probation.set(demoted, true);
      }
      return true;
    }
    this.window.set(key, true);
    if (this.window.size > this.windowCap) {
      const candidate = first(this.window);
      this.window.delete(candidate);
      if (this.probation.size + this.protected.size < this.mainCap) {
        this.probation.set(candidate, true);
      } else {
        const area = this.probation.size ? this.probation : this.protected;
        const victim = first(area);
        const c = this.seen.get(candidate), v = this.seen.get(victim);
        if (c > v) {
          area.delete(victim);
          this.probation.set(candidate, true);
          this.duel = `duel ${candidate}(${c}) vs ${victim}(${v}): ${candidate} in`;
        } else {
          this.duel = `duel ${candidate}(${c}) vs ${victim}(${v}): ${candidate} out`;
        }
      }
    }
    return false;
  }
  state() {
    const j = (m) => [...m.keys()].join(' ');
    return `window [${j(this.window)}] probation [${j(this.probation)}] protected [${j(this.protected)}] ${this.duel}`.trimEnd();
  }
}

/** Small queue (1 slot here), main queue (2 slots) and a ghost list of names dropped from small. */
class S3Fifo {
  constructor(capacity) {
    this.capacity = capacity;
    this.smallCap = Math.max(1, Math.floor(capacity / 10));
    this.small = []; this.main = []; this.freq = new Map();
    this.ghost = new Map(); this.ghostCap = capacity - this.smallCap;
  }
  access(key) {
    if (this.freq.has(key)) { this.freq.set(key, Math.min(this.freq.get(key) + 1, 3)); return true; }
    while (this.small.length + this.main.length >= this.capacity) {
      if (this.small.length >= this.smallCap || !this.main.length) this.evictSmall();
      else this.evictMain();
    }
    this.freq.set(key, 0);
    if (this.ghost.has(key)) { this.ghost.delete(key); this.main.push(key); } else this.small.push(key);
    return false;
  }
  evictSmall() {
    const key = this.small.shift();
    if (this.freq.get(key) > 0) { this.freq.set(key, 0); this.main.push(key); return; }
    this.freq.delete(key);
    this.ghost.set(key, true);
    if (this.ghost.size > this.ghostCap) this.ghost.delete(first(this.ghost));
  }
  evictMain() {
    for (;;) {
      const key = this.main.shift();
      if (this.freq.get(key) > 0) { this.freq.set(key, this.freq.get(key) - 1); this.main.push(key); }
      else { this.freq.delete(key); return; }
    }
  }
  state() {
    const f = (q) => q.map((k) => `${k}:${this.freq.get(k)}`).join(' ');
    return `small [${f(this.small)}] main [${f(this.main)}] ghost [${[...this.ghost.keys()].join(' ')}]`;
  }
}

/** One FIFO queue, a visited bit per key and a hand that walks from the oldest key. */
class Sieve {
  constructor(capacity) { this.capacity = capacity; this.queue = []; this.visited = new Map(); this.hand = 0; }
  access(key) {
    if (this.visited.has(key)) { this.visited.set(key, true); return true; } // a hit only sets a bit
    if (this.queue.length === this.capacity) {
      while (this.visited.get(this.queue[this.hand])) { // clear bits until an unvisited key
        this.visited.set(this.queue[this.hand], false);
        this.hand = (this.hand + 1) % this.queue.length;
      }
      const [victim] = this.queue.splice(this.hand, 1); // the hand now points at the next newer key
      this.visited.delete(victim);
      if (this.hand === this.queue.length) this.hand = 0; // walked past the newest key: wrap
    }
    this.queue.push(key); // new keys always join at the newest end, not at the hand
    this.visited.set(key, false);
    return false;
  }
  // oldest first; * = visited bit set; ^ marks the key the hand points at
  state() {
    return this.queue.map((k, i) => (i === this.hand ? '^' : '') + k + (this.visited.get(k) ? '*' : '')).join(' ');
  }
}

const POLICIES = { FIFO: Fifo, LRU: Lru, LFU: Lfu, 'W-TinyLFU': WTinyLfu, 'S3-FIFO': S3Fifo, SIEVE: Sieve };

for (const [name, [seq, policies]] of Object.entries(SCENARIOS)) {
  const keys = seq.split(' ');
  console.log(`\n=== ${name}: ${seq}`);
  for (const policyName of policies) {
    const cache = new POLICIES[policyName](CAPACITY);
    let hits = 0;
    console.log(`  ${policyName}`);
    for (const key of keys) {
      const hit = cache.access(key);
      hits += hit ? 1 : 0;
      console.log(`    ${key}  ${hit ? 'hit ' : 'miss'}  ${cache.state()}`);
    }
    console.log(`    hits: ${hits} of ${keys.length}`);
  }
}
