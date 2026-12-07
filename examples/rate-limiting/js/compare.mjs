// Run all six limiters on the same traffic and print what each one let through.
//
// Every limiter gets the same small setup as the algorithms page: "5 requests per 5 seconds"
// for the windows, and a bucket of 5 that refills (or drains) 1 per second for the buckets.
// Each limiter starts fresh for each scenario, as a key that has been quiet for a long time.
//
// Run:  node compare.mjs
import {
  GCRA, FixedWindow, LeakyBucketQueue, SlidingLog, SlidingWindowCounter, TokenBucket, fakeClock,
} from './limiters.mjs';

const LIMIT = 5;
const WINDOW = 5;
const RATE = LIMIT / WINDOW; // 1 request per second

// Taught in this order on the page: from the simplest to the cleverest.
const makeLimiters = (clock) => ({
  'fixed window': new FixedWindow(LIMIT, WINDOW, clock),
  'sliding log': new SlidingLog(LIMIT, WINDOW, clock),
  'sliding counter': new SlidingWindowCounter(LIMIT, WINDOW, clock),
  'leaky bucket (queue)': new LeakyBucketQueue(LIMIT, RATE, clock),
  'token bucket': new TokenBucket(LIMIT, RATE, clock),
  GCRA: new GCRA(LIMIT, RATE, clock),
});

/** Most timestamps inside any half-open interval [t, t + span). */
function peak(times, span) {
  const sorted = [...times].sort((a, b) => a - b);
  let best = 0;
  let start = 0;
  sorted.forEach((t, end) => {
    while (t - sorted[start] >= span - 1e-9) start++;
    best = Math.max(best, end - start + 1);
  });
  return best;
}

const repeat = (n, t) => Array(n).fill(t);
const overload = [];
for (let s = 0; s < 20; s++) for (let i = 0; i < 3; i++) overload.push(Math.round((s + i * 0.1) * 10) / 10);

const SCENARIOS = {
  '1. slow: one every 2 s': [0, 2, 4, 6, 8],
  '2. a burst that fits: 5 at once': repeat(5, 0),
  '3. a burst that overflows: 8 at once': repeat(8, 0),
  '4. the edge: 5 at 4.9 s, 5 at 5.0 s': [...repeat(5, 4.9), ...repeat(5, 5)],
  '5. 5 at 4.9 s, 5 more at 7.5 s': [...repeat(5, 4.9), ...repeat(5, 7.5)],
  '6. overload: 3 a second for 20 s': overload,
};

const fmt = (t) => String(Math.round(t * 10) / 10);

function run(name, arrivals) {
  const clock = fakeClock();
  const limiters = makeLimiters(clock);
  const served = Object.fromEntries(Object.keys(limiters).map((k) => [k, []])); // when each reached the server
  for (const t of arrivals) {
    clock.now = t;
    for (const [label, limiter] of Object.entries(limiters)) {
      const d = limiter.tryAcquire();
      if (d.allowed) served[label].push(t + d.delay); // the queue sends it later
    }
  }
  console.log(`\n${name} (${arrivals.length} requests)`);
  for (const [label, times] of Object.entries(served)) {
    const rejected = arrivals.length - times.length;
    const ok = String(times.length).padStart(2);
    if (arrivals.length <= 10) {
      console.log(`  ${label.padEnd(21)} ${ok} ok, ${rejected} rejected   served at: ${times.map(fmt).join(' ')}`);
    } else {
      console.log(`  ${label.padEnd(21)} ${ok} ok   most in any 5 s: ${String(peak(times, 5)).padStart(2)}   in any 1 s: ${peak(times, 1)}`);
    }
  }
}

for (const [scenario, arrivals] of Object.entries(SCENARIOS)) run(scenario, arrivals);
