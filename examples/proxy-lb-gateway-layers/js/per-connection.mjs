// Layer 4 vs layer 7 balancing on the same traffic.
//
// Six backends, each finishing one request in 10 ms (100 a second). Clients each hold one
// long-lived connection and send 60 requests a second on it for 10 seconds. We count how many
// requests each backend gets and how long the slowest requests wait.
// Run: node per-connection.mjs   (Node 20+, no dependencies)

const BACKENDS = 6;
const SERVICE_MS = 10; // one request takes 10 ms, so a backend finishes 100 a second
const RATE = 60; // requests a second on each connection
const SECONDS = 10;

/** Every request as [arrival time in ms, connection number], evenly spaced per connection. */
function traffic(connections) {
  const gap = 1000 / RATE;
  const reqs = [];
  for (let c = 0; c < connections; c++)
    for (let i = 0; i < RATE * SECONDS; i++) reqs.push([c * 3.7 + i * gap, c]);
  return reqs.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

function run(connections, mode, slow = 1) {
  const finishTimes = Array.from({ length: BACKENDS }, () => []); // when each backend's requests finish
  const freeAt = new Array(BACKENDS).fill(0); // when each backend runs out of work
  let turn = 0;
  const next = () => turn++ % BACKENDS;
  const backendOfConn = new Map();
  const waits = [];
  const unanswered = (i, t) => finishTimes[i].filter((f) => f > t).length;
  for (const [t, conn] of traffic(connections)) {
    let b;
    if (mode === 'L4') {
      // one choice per connection, made when it opens
      if (!backendOfConn.has(conn)) backendOfConn.set(conn, next());
      b = backendOfConn.get(conn);
    } else if (mode === 'L7 round robin') {
      b = next(); // one choice per request, in turn
    } else {
      // L7 least outstanding: fewest unanswered right now; ties go to whoever is next in turn
      const first = next();
      const order = Array.from({ length: BACKENDS }, (_, k) => (first + k) % BACKENDS);
      b = order.reduce((best, i) => (unanswered(i, t) < unanswered(best, t) ? i : best));
    }
    const service = SERVICE_MS * (b === 0 ? slow : 1); // backend 1 may be slower
    const start = Math.max(t, freeAt[b]); // wait in that backend's queue if it is busy
    freeAt[b] = start + service;
    finishTimes[b].push(freeAt[b]);
    waits.push(freeAt[b] - t);
  }
  const perSecond = finishTimes.map((f) => Math.floor(f.length / SECONDS));
  const p95 = waits.sort((a, b) => a - b)[Math.floor(waits.length * 0.95)];
  console.log(
    `  ${mode.padEnd(22)} requests/s per backend [${perSecond.join(', ')}]  p95 ${Math.round(p95).toLocaleString('en-US')} ms`,
  );
}

console.log('A. 4 connections, 6 backends');
run(4, 'L4');
run(4, 'L7 round robin');
console.log('B. 8 connections, 6 backends');
run(8, 'L4');
run(8, 'L7 round robin');
console.log('C. 4 connections, backend 1 three times slower');
run(4, 'L7 round robin', 3);
run(4, 'L7 least outstanding', 3);
