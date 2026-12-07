// The toy pool from Part 1, small enough to follow by hand.
//
// Three backends, A, B and C. A and B need 2 s of work per request; C needs 2, 3 or 6 s depending
// on the scenario. Each backend works on one request at a time; the rest wait in its line.
// One request arrives at the start of every second. Each row shows, right after that second's
// request was sent, how many requests each backend holds (working plus waiting).
//
// Rules:
//   round robin   A, B, C, A, B, C, ...
//   fewest        the backend holding the fewest requests right now
// Ties go to the tied backends in turn, as nginx's least_conn does.
//
// Run: node tiny.mjs

const NAMES = 'ABC';
const pad = (v, n) => String(v).padStart(n);

function run(rule, work, seconds = 60, show = 12) {
  const freeAt = [0, 0, 0]; // when each backend finishes everything it holds
  let finishes = [[], [], []]; // finish time of each request it holds
  let turn = 0;
  const waits = [];
  const sent = [0, 0, 0];
  console.log(`\n${rule}; seconds of work per request: A ${work[0]}, B ${work[1]}, C ${work[2]}`);
  console.log('  second  request  to   holding A  B  C   answered after');
  for (let t = 0; t < seconds; t++) {
    finishes = finishes.map((fs) => fs.filter((f) => f > t)); // finished requests leave
    let holding = finishes.map((fs) => fs.length);
    let pick;
    if (rule === 'round robin') {
      pick = t % 3;
    } else {
      const low = Math.min(...holding);
      const tied = [0, 1, 2].filter((i) => holding[i] === low);
      pick = tied.find((i) => i >= turn) ?? tied[0]; // ties in turn
      turn = (pick + 1) % 3;
    }
    freeAt[pick] = Math.max(t, freeAt[pick]) + work[pick];
    finishes[pick].push(freeAt[pick]);
    waits.push(freeAt[pick] - t);
    sent[pick] += 1;
    holding = finishes.map((fs) => fs.length);
    if (t < show || t === seconds - 1) {
      console.log(
        `  ${pad(t, 6)}  r${String(t + 1).padEnd(6)}  ${NAMES[pick]}           ` +
          `${pad(holding[0], 2)} ${pad(holding[1], 2)} ${pad(holding[2], 2)}   ${pad(waits.at(-1), 3)} s`,
      );
    } else if (t === show) {
      console.log('     ...');
    }
  }
  console.log(
    `  after ${seconds} requests: slowest answer ${Math.max(...waits)} s, ` +
      `sent to A/B/C: ${sent[0]}/${sent[1]}/${sent[2]}`,
  );
}

run('round robin', [2, 2, 2], 60, 6);
run('round robin', [2, 2, 3], 60, 6);
run('round robin', [2, 2, 6]);
run('fewest', [2, 2, 6]);
