// How one response crosses an open TCP connection, round trip by round trip.
//
// Prints the state tables behind the Slow Start, Connection Reuse and Head-of-Line Blocking page:
// slow start for three response sizes, the same response with two initial windows, a lost packet
// under two congestion control rules, two TLS record sizes, and a reused connection after an idle
// gap with the Linux idle reset on and off. Arithmetic only, no network needed.
//
// The loss model is simplified in the same way as the page's simulation: after a loss the window
// is cut once, then grows by one packet per round trip. Real CUBIC grows along a curve, not a line.
//
// Run: node slow-start.mjs

const MSS = 1460; // bytes of data in one TCP packet
const RTT = 150; // ms, the running example: Mumbai to a server on another continent

const packetsFor = (sizeBytes) => Math.ceil(sizeBytes / MSS);

/**
 * Send `packets` starting from `window`, one round trip per round.
 * The window doubles after every round with no loss (slow start). A round with a lost packet cuts
 * the window to `cut` of its size and ends slow start: from then on it grows by one packet a
 * round. The lost packet is sent again in the next round.
 */
function send(packets, window, loseInRound = null, cut = 0.7) {
  const rows = [];
  let delivered = 0;
  let slowStart = true;
  for (let round = 1; delivered < packets; round++) {
    const sent = Math.min(window, packets - delivered);
    const lost = round === loseInRound ? 1 : 0;
    delivered += sent - lost;
    rows.push({ round, window, sent, lost, delivered, left: packets - delivered, arrivesMs: (round - 1) * RTT });
    if (lost) {
      window = Math.max(2, Math.floor(window * cut));
      slowStart = false;
    } else if (slowStart) {
      window *= 2;
    } else {
      window += 1;
    }
  }
  return rows;
}

const pad = (v, n) => String(v).padStart(n);

function show(title, rows) {
  console.log(title);
  console.log('  round  window  sent  lost  delivered  left  arrives after first byte');
  for (const r of rows) {
    console.log(`  ${pad(r.round, 5)}  ${pad(r.window, 6)}  ${pad(r.sent, 4)}  ${pad(r.lost, 4)}  ` +
      `${pad(r.delivered, 9)}  ${pad(r.left, 4)}  ${pad(r.arrivesMs, 5)} ms`);
  }
  console.log();
}

/** Linux with tcp_slow_start_after_idle=1: halve the window for every full RTO of silence,
 *  but never below the initial window. */
function idleWindow(window, idleMs, rtoMs, initcwnd = 10) {
  const restart = Math.min(initcwnd, window);
  let idle = idleMs;
  while (idle - rtoMs > 0 && window > restart) {
    idle -= rtoMs;
    window = Math.floor(window / 2);
  }
  return Math.max(window, restart);
}

/** Bytes the browser can use after the first round: only whole TLS records can be checked. */
function usableAfterRoundOne(recordBytes, window = 10) {
  const arrived = window * MSS;
  return Math.floor(arrived / recordBytes) * recordBytes;
}

console.log(`Window starts at 10 packets of ${MSS} bytes, round trip ${RTT} ms\n`);
for (const kb of [10, 30, 100]) {
  const n = packetsFor(kb * 1000);
  show(`${kb} KB response = ${n} packets`, send(n, 10));
}

const n = packetsFor(100_000);
console.log('Same 100 KB, two initial windows:');
for (const start of [10, 30]) {
  const rows = send(n, start);
  console.log(`  initial window ${pad(start, 2)}: ${rows.map((r) => r.sent).join(' + ')} packets, ` +
    `${rows.length} rounds, last byte ${rows.at(-1).arrivesMs} ms after the first`);
}
console.log();

show('100 KB, one packet lost in round 2, window cut to 70% (CUBIC)', send(n, 10, 2, 0.7));
show('100 KB, one packet lost in round 2, window cut to 50% (Reno)', send(n, 10, 2, 0.5));

console.log('First round carries 10 packets = 14,600 bytes. Usable at once, by TLS record size:');
for (const record of [16_384, 4_096]) {
  console.log(`  ${pad(record, 6)}-byte records: ${pad(usableAfterRoundOne(record), 6)} bytes usable`);
}
console.log();

const rto = RTT + 200; // Linux: about the round trip plus a 200 ms minimum
console.log(`A warm connection (window 80) sits idle for 2,000 ms; RTO about ${rto} ms`);
for (const setting of [1, 0]) {
  const w = setting ? idleWindow(80, 2000, rto) : 80;
  const rows = send(n, w);
  console.log(`  tcp_slow_start_after_idle = ${setting}: window ${pad(w, 2)}, the next 100 KB takes ` +
    `${rows.length} round(s): ${rows.map((r) => r.sent).join(' + ')} packets`);
}
