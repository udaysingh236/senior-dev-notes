// How many round trips does a response need: on a new (cold) connection, and on a warm one?
//
// Same input, two settings. A cold connection starts with a window of 10 segments and doubles it
// every round trip (slow start). A warm connection already has a window as large as the pipe
// (the bandwidth-delay product), so it sends at full speed from the first round trip.
// No network needed: this is the arithmetic the page walks through, done for many sizes at once.

const MSS = 1460; // bytes of data in one segment
const INITIAL_WINDOW = 10; // segments, RFC 6928

/** The bandwidth-delay product: how many segments fit in the pipe during one round trip. */
function pipeSegments(bandwidthBits, rttS) {
  return ((bandwidthBits / 8) * rttS) / MSS;
}

/** Round trips to send the response. Cold: 10, 20, 40, ... segments. Warm: a full pipe. */
function roundTrips(sizeBytes, bandwidthBits, rttS, warm) {
  const segments = Math.ceil(sizeBytes / MSS);
  const pipe = pipeSegments(bandwidthBits, rttS);
  let window = warm ? pipe : INITIAL_WINDOW;
  let sent = 0;
  let rounds = 0;
  while (sent < segments) {
    sent += Math.min(window, pipe); // the link cannot carry more than one pipe per round trip
    window *= 2; // every segment acknowledged adds one segment: the window doubles
    rounds++;
  }
  return rounds;
}

/** Long-run rate of a loss-based TCP: (MSS / RTT) x 1.22 / sqrt(loss), in Mbit/s. */
function mathisMbit(loss, rttS) {
  return ((((MSS / rttS) * 1.22) / Math.sqrt(loss)) * 8) / 1_000_000;
}

const rtt = 0.1; // 100 ms round trip
console.log('100 ms round trip. Round trips to send the response (handshakes not counted):');
const pad = (v, n) => String(v).padStart(n);
console.log(`${''.padStart(8)} | ${'50 Mbit/s link'.padStart(14)} | ${'1 Gbit/s link'.padStart(14)}`);
console.log(`${'size'.padStart(8)} | ${pad('cold', 6)} ${pad('warm', 6)} | ${pad('cold', 6)} ${pad('warm', 6)}`);
for (const size of [14_600, 100_000, 1_000_000, 10_000_000]) {
  const row = [50e6, 1e9].flatMap((bw) => [false, true].map((warm) => roundTrips(size, bw, rtt, warm)));
  console.log(`${pad(Math.floor(size / 1000), 5)} KB | ${pad(row[0], 6)} ${pad(row[1], 6)} | ${pad(row[2], 6)} ${pad(row[3], 6)}`);
}

console.log('\nLong-run rate under random loss (Mathis), whatever the link speed:');
for (const loss of [0.01, 0.001]) {
  for (const rttMs of [100, 50]) {
    const rate = mathisMbit(loss, rttMs / 1000);
    console.log(`  loss ${(loss * 100).toFixed(1)}%, round trip ${String(rttMs).padStart(3)} ms: ${rate.toFixed(1).padStart(5)} Mbit/s`);
  }
}
