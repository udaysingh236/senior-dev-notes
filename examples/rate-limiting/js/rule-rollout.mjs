// A rule change reaching a fleet of limiters, and how to read the limiter's counters.
// Run: node rule-rollout.mjs
// No dependencies. All numbers are illustrative.

// --- Part 1: the rule store, and four limiters that each keep a cached copy ---
const RULES = { 1: 10, 2: 4 }; // rule version -> allowed requests per 10-second window
const PUBLISHED_AT = 2.5; // the store holds v2 from this second on
// The second at which each limiter next asks the store (its poll), which is when it learns v2.
const POLLS_AT = { L1: 4, L2: 7, L3: 3, L4: 9 };

/** A limiter knows v2 only once it has polled after the store was updated. */
function holdsVersion(limiter, now) {
  return POLLS_AT[limiter] <= now && POLLS_AT[limiter] > PUBLISHED_AT ? 2 : 1;
}

/** One user sends 1 request a second; the load balancer rotates over L1..L4.
 * The counter is shared (one count per user per window), the rule is not. */
function rollout() {
  let count = 0;
  const stats = { allowed: 0, rejected: 0 };
  console.log('Rule change in flight (v1: 10 per 10 s, v2: 4 per 10 s, shared count):');
  console.log('  t  limiter  holds  count  verdict');
  for (let second = 1; second < 10; second++) {
    const limiter = `L${((second - 1) % 4) + 1}`;
    const version = holdsVersion(limiter, second);
    const allowed = count < RULES[version];
    console.log(
      `  ${second}  ${limiter}       v${version}     ${String(count).padStart(3)}    ${allowed ? 'allowed' : 'REJECTED'}`,
    );
    if (allowed) {
      count += 1;
      stats.allowed += 1;
    } else {
      stats.rejected += 1;
    }
  }
  console.log(`  allowed ${stats.allowed} against a new limit of ${RULES[2]}`);
}

// --- Part 2: three limiters' counters, same rule, three different stories ---
/** Share rejected, rejections per rejected key, and a rule-of-thumb reading (ours, illustrative). */
function readCounters(name, allowed, rejected, keysRejected, backendBusy) {
  const share = (rejected / (allowed + rejected)) * 100;
  const perKey = rejected / keysRejected;
  let verdict = 'doing its job: a few keys turned away again and again';
  if (backendBusy >= 85 && share < 5) verdict = 'too loose: little rejected, backend still overloaded';
  else if (share >= 5 && perKey <= 3 && backendBusy < 70)
    verdict = 'too strict: many keys turned away, backend has room';
  console.log(
    `  ${name}: ${share.toFixed(1)}% rejected, ${perKey.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} per rejected key, backend ${backendBusy}% busy -> ${verdict}`,
  );
}

rollout();
console.log('\nReading the counters (free plan, /search, one minute):');
readCounters('A', 9_000, 1_000, 500, 40);
readCounters('B', 9_900, 100, 2, 95);
readCounters('C', 9_000, 1_000, 3, 45);
