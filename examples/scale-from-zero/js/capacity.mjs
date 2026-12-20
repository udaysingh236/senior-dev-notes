// The recipe app's numbers at every stop on the page, worked by code so the page can be checked.
// Run: node capacity.mjs
const REQUESTS_PER_USER_PER_DAY = 20;
const PEAK_FACTOR = 3;
const APP_MS = 20, DB_MS = 4; // processor time per request
const PLAN = 0.7; // keep each part at most 70% busy at the peak

const peakRps = (users) => ((users * REQUESTS_PER_USER_PER_DAY) / 86_400) * PEAK_FACTOR;
const planned = (cores, ms) => cores * (1000 / ms) * PLAN; // requests a second a machine should take

const fmt = (n, d = 0) => n.toLocaleString('en', { maximumFractionDigits: d, minimumFractionDigits: d });
console.log('users'.padStart(12), 'peak req/s'.padStart(11), 'app servers (4-core)'.padStart(21), 'db load'.padStart(9));
for (const users of [10_000, 300_000, 1_000_000, 3_000_000, 40_000_000]) {
  const peak = peakRps(users);
  const servers = Math.ceil(peak / planned(4, APP_MS));
  const db = `${Math.round((peak / planned(4, DB_MS)) * 100)}%`;
  console.log(fmt(users).padStart(12), fmt(peak).padStart(11), String(servers).padStart(21), db.padStart(9));
}

console.log(`\nstop 1, app and database on one 4-core machine: ${fmt(planned(4, APP_MS + DB_MS))} req/s planned`);

const reads = 2100 * 0.9, writes = 2100 * 0.1;
for (const hit of [0.8, 0.9, 0.95]) {
  const misses = reads * (1 - hit);
  console.log(`stop 4, cache answers ${hit * 100}%: ${fmt(misses)} reads + ${fmt(writes)} writes = ${fmt(misses + writes)} req/s on the database`);
}

// Uptime: copies side by side multiply the chances of being down; a chain multiplies the chances of being up.
const HOURS = 365 * 24;
const one = 0.995;
const pair = 1 - (1 - one) ** 2;
console.log(`\none server down ${fmt((1 - one) * HOURS)} h/yr; a pair down ${fmt((1 - pair) * HOURS * 60)} min/yr`);
const chain = 0.999 * pair * one;
console.log(`chain LB x app pair x one DB = ${fmt(chain * 100, 4)}%, down ${fmt((1 - chain) * HOURS)} h/yr`);
const chain2 = 0.999 * pair * pair;
console.log(`chain LB x app pair x DB pair = ${fmt(chain2 * 100, 4)}%, down ${fmt((1 - chain2) * HOURS)} h/yr`);
