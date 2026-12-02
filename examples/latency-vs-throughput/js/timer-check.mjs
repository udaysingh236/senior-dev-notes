import { setTimeout as sleep } from 'node:timers/promises';
const n = 500;
const t0 = performance.now();
for (let i = 0; i < n; i++) await sleep(2.05);
console.log(`asked 2.05 ms, got ${((performance.now() - t0) / n).toFixed(2)} ms per call`);
