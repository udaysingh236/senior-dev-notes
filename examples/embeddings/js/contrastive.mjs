// Train a tiny embedding model with contrastive learning, with and without negatives.
// The model: every word gets a 2-number vector (a word-embedding table, like an LLM's token table).
// A sentence's vector is the average of its word vectors (mean pooling), and we compare sentences
// by the angle between their vectors (cosine similarity). Training sees 4 pairs of sentences that
// mean the same thing. With negatives, each sentence is pulled toward its partner and pushed away
// from the 6 others in the batch. Without negatives, it is only pulled.

const PAIRS = [
  ['refund my order', 'i want my money back'],
  ['where is my parcel', 'my package has not arrived'],
  ['reset my password', 'i forgot my login'],
  ['when do you open', 'what are your hours'],
];
const TEXTS = PAIRS.flat(); // 8 sentences; partners are 0-1, 2-3, ...
const VOCAB = [...new Set(TEXTS.flatMap((t) => t.split(' ')))].sort();
const TEMPERATURE = 0.2; // divides scores before softmax

/** A small seeded random generator, identical in the Python version. */
export function mulberry32(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function initTable(seed) {
  const rand = mulberry32(seed);
  return Object.fromEntries(VOCAB.map((w) => [w, [rand() * 2 - 1, rand() * 2 - 1]]));
}

/** Mean pooling: average the word vectors. */
function embed(table, text) {
  const words = text.split(' ');
  return [0, 1].map((d) => words.reduce((s, w) => s + table[w][d], 0) / words.length);
}

const angle = (v) => Math.atan2(v[1], v[0]);

/** Cosine similarity of two 2-number vectors is the cosine of the angle between them. */
const similarity = (table, a, b) => Math.cos(angle(embed(table, a)) - angle(embed(table, b)));

/** scores: Map of cosine similarity of one sentence with every other sentence in the batch.
 *  Returns the loss and, for each score, which way and how hard training should push it. */
function rowLoss(scores, partner) {
  const scaled = [...scores].map(([j, s]) => [j, s / TEMPERATURE]);
  const top = Math.max(...scaled.map(([, s]) => s)); // subtract the largest so exp() never overflows
  const exps = new Map(scaled.map(([j, s]) => [j, Math.exp(s - top)]));
  const total = [...exps.values()].reduce((a, b) => a + b, 0);
  const share = new Map([...exps].map(([j, e]) => [j, e / total]));
  const loss = -Math.log(share.get(partner)); // near 0 when the partner takes all the share
  // Positive push = lower this score; negative = raise it. The partner's is always negative.
  const push = new Map([...share].map(([j, p]) => [j, (p - (j === partner ? 1 : 0)) / TEMPERATURE]));
  return { loss, push };
}

/** One step of gradient descent on the whole batch. Returns the average loss. */
function trainStep(table, lr, useNegatives) {
  const vecs = TEXTS.map((t) => embed(table, t));
  const th = vecs.map(angle);
  const n = TEXTS.length;
  const gradTh = new Array(n).fill(0); // how the loss changes with each angle
  let total = 0;
  for (let i = 0; i < n; i++) {
    const p = i ^ 1; // the partner's index: 0<->1, 2<->3, ...
    let loss;
    let push;
    if (useNegatives) {
      const scores = new Map([...Array(n).keys()].filter((j) => j !== i).map((j) => [j, Math.cos(th[i] - th[j])]));
      ({ loss, push } = rowLoss(scores, p));
    } else {
      loss = 1 - Math.cos(th[i] - th[p]); // only pull partners together
      push = new Map([[p, -1]]);
    }
    total += loss;
    for (const [j, dScore] of push) {
      const s = Math.sin(th[i] - th[j]); // d cos(a - b)/da = -sin(a - b)
      gradTh[i] += dScore * -s;
      gradTh[j] += dScore * s;
    }
  }
  // Push each angle's gradient back through atan2 and the average to the word vectors.
  const grads = Object.fromEntries(VOCAB.map((w) => [w, [0, 0]]));
  TEXTS.forEach((t, i) => {
    const [a, b] = vecs[i];
    const r2 = a * a + b * b;
    const words = t.split(' ');
    for (const w of words) {
      grads[w][0] += (gradTh[i] * (-b / r2)) / words.length;
      grads[w][1] += (gradTh[i] * (a / r2)) / words.length;
    }
  });
  for (const w of VOCAB) {
    table[w][0] -= lr * grads[w][0];
    table[w][1] -= lr * grads[w][1];
  }
  return total / n;
}

function report(table, label) {
  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const pairSims = PAIRS.map(([a, b]) => similarity(table, a, b));
  const other = [];
  for (let i = 0; i < TEXTS.length; i++)
    for (let j = i + 1; j < TEXTS.length; j++) if (j !== (i ^ 1)) other.push(similarity(table, TEXTS[i], TEXTS[j]));
  console.log(`${label}: partners ${avg(pairSims).toFixed(2)}, unrelated ${avg(other).toFixed(2)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const useNegatives of [true, false]) {
    const table = initTable(7);
    const name = useNegatives ? 'with negatives' : 'without negatives';
    report(table, `${name.padEnd(18)} before training`);
    for (let k = 0; k < 300; k++) trainStep(table, 0.05, useNegatives);
    report(table, `${name.padEnd(18)} after 300 steps `);
    const q = 'i want my refund'; // a sentence the model never saw
    const best = TEXTS.reduce((a, b) => (similarity(table, q, b) > similarity(table, q, a) ? b : a));
    console.log(`${''.padEnd(18)} new query "${q}": closest "${best}" (${similarity(table, q, best).toFixed(2)}), ` +
      `"reset my password" ${similarity(table, q, 'reset my password').toFixed(2)}\n`);
  }
}
