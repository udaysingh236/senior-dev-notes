// SLIs, SLOs and error budgets on one month of a checkout service, minute by minute.
// Same month as python/slo_demo.py: 30 days, 25 requests a minute, SLO 99.9%, a 5-minute blip
// on day 4, a 20-minute outage on day 11, a 3-day slow leak on days 19-21 and 0.02% background
// errors. Prints the same five sections as the Python version:
//   1. the error budget and what each problem spent
//   2. the budget left at the end of chosen days
//   3. what happens if the leak lasts 4 days instead of 3
//   4. when each alert design starts firing, and when it stops after the problem ends
//   5. the outage minute by minute: the 5-minute and 1-hour burn rates
// Run: node slo-demo.mjs   (Node 20+, no dependencies)

const DAY = 24 * 60; // minutes in a day
const MINUTES = 30 * DAY; // 43,200 minutes in 30 days
const PER_MINUTE = 25; // requests a minute
const SLO = 0.999; // 99.9% of requests must be good
const BACKGROUND = 0.0002; // 0.02% of requests fail on a normal day

const BLIP = { name: '5-minute blip, 5% errors', start: 3 * DAY + 600, minutes: 5, errorRate: 0.05 };
const OUTAGE = { name: '20-minute outage, 100% errors', start: 10 * DAY + 840, minutes: 20, errorRate: 1.0 };
const LEAK = { name: '3-day slow leak, 0.3% errors', start: 18 * DAY, minutes: 3 * DAY, errorRate: 0.003 };
const INCIDENTS = [BLIP, OUTAGE, LEAK];

/** Expected failed requests in each minute of the month. */
function badRequestsPerMinute(incidents) {
  const bad = new Array(MINUTES).fill(PER_MINUTE * BACKGROUND);
  for (const inc of incidents) {
    for (let m = inc.start; m < inc.start + inc.minutes; m++) bad[m] = PER_MINUTE * inc.errorRate;
  }
  return bad;
}

/** prefix[m] = failed requests in minutes 0 .. m-1, so any window is one subtraction. */
function runningTotal(bad) {
  const prefix = [0];
  for (const b of bad) prefix.push(prefix[prefix.length - 1] + b);
  return prefix;
}

/** Error rate over the last `window` minutes, divided by the allowed error rate (1 - SLO). */
function burnRate(prefix, end, window) {
  const start = Math.max(0, end - window);
  const errors = prefix[end] - prefix[start];
  const requests = (end - start) * PER_MINUTE;
  return errors / requests / (1 - SLO);
}

// Burn-rate alerts: name, burn rate, long window, short window (minutes).
const ALERTS = [
  ['page: 14.4x over 1 h and 5 min', 14.4, 60, 5],
  ['page: 6x over 6 h and 30 min', 6, 360, 30],
  ['ticket: 1x over 3 days and 6 h', 1, 3 * DAY, 360],
];

const num = (x, digits = 0) => x.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const pct = (x, digits = 0) => `${(x * 100).toFixed(digits)}%`;

const bad = badRequestsPerMinute(INCIDENTS);
const prefix = runningTotal(bad);
const total = MINUTES * PER_MINUTE;
const budget = total * (1 - SLO); // failed requests we may have this month

console.log(`1. Requests this month: ${num(total)}. SLO 99.9%: error budget = ${num(budget)} failed requests`);
console.log(`  as time: ${num(MINUTES)} minutes x 0.1% = ${(MINUTES * (1 - SLO)).toFixed(1)} minutes of full outage`);
const quietMinutes = MINUTES - INCIDENTS.reduce((s, inc) => s + inc.minutes, 0); // minutes with no incident
const spentBackground = quietMinutes * PER_MINUTE * BACKGROUND;
console.log(`  background 0.02%: ${spentBackground.toFixed(0).padStart(6)} failed (${pct(spentBackground / budget).padStart(4)} of budget)`);
for (const inc of INCIDENTS) {
  const spent = inc.minutes * PER_MINUTE * inc.errorRate;
  console.log(`  ${inc.name.padEnd(31)}: ${spent.toFixed(0).padStart(6)} failed (${pct(spent / budget).padStart(4)} of budget)`);
}
const used = prefix[prefix.length - 1];
console.log(`  month total: ${num(used)} failed, SLI = ${pct(1 - used / total, 4)}, budget left = ${pct(1 - used / budget)}`);

console.log('2. Budget left at the end of each day');
for (const day of [1, 2, 3, 4, 10, 11, 18, 19, 20, 21, 30]) {
  const spent = prefix[day * DAY];
  console.log(`  day ${String(day).padStart(2)}: spent ${spent.toFixed(1).padStart(7)}, left ${(budget - spent).toFixed(1).padStart(7)} (${pct((budget - spent) / budget, 1).padStart(6)})`);
}

const longLeak = { ...LEAK, name: '4-day slow leak', minutes: 4 * DAY };
const used4 = badRequestsPerMinute([BLIP, OUTAGE, longLeak]).reduce((s, b) => s + b, 0);
console.log(`3. If the leak lasts 4 days: ${num(used4, 1)} failed, SLI = ${pct(1 - used4 / total, 4)}, ` +
  `budget left = ${num(budget - used4, 1)} (${pct((budget - used4) / budget, 1)})`);

const oneWindow = (rate, w) => (m) => burnRate(prefix, m, w) >= rate;
const twoWindows = (rate, longW, shortW) => (m) =>
  burnRate(prefix, m, longW) >= rate && burnRate(prefix, m, shortW) >= rate;
const designs = [
  ['naive: errors > 1% over 5 min', (m) => burnRate(prefix, m, 5) * (1 - SLO) > 0.01],
  ['one window: 14.4x over 1 h', oneWindow(14.4, 60)],
  ...ALERTS.map(([name, rate, longW, shortW]) => [name, twoWindows(rate, longW, shortW)]),
];

console.log('4. When does each alert start, and when does it stop after the problem ends?');
for (const inc of INCIDENTS) {
  console.log(`  ${inc.name}`);
  const end = inc.start + inc.minutes;
  for (const [name, check] of designs) {
    let fired = null;
    for (let m = inc.start + 1; m <= end + 360; m++) if (check(m)) { fired = m; break; }
    if (fired === null) {
      console.log(`    ${name.padEnd(31)}  never fires`);
      continue;
    }
    let stop = Math.max(fired, end);
    while (check(stop)) stop++;
    console.log(`    ${name.padEnd(31)}  fires after ${String(fired - inc.start).padStart(4)} min, stops ${String(stop - end).padStart(4)} min after the end`);
  }
}

console.log('5. The outage minute by minute (minutes since it started; it ends at 20)');
console.log('   minute  bad in last 5 min  burn 5 min  bad in last hour  burn 1 h');
for (const t of [1, 5, 10, 20, 21, 25, 26, 40, 60, 79, 80]) {
  const m = OUTAGE.start + t;
  console.log(`   ${String(t).padStart(6)}  ${(prefix[m] - prefix[m - 5]).toFixed(1).padStart(17)}  ${burnRate(prefix, m, 5).toFixed(1).padStart(10)}` +
    `  ${(prefix[m] - prefix[m - 60]).toFixed(1).padStart(16)}  ${burnRate(prefix, m, 60).toFixed(1).padStart(8)}`);
}
