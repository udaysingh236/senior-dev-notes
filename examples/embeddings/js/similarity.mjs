// Compare five support messages: by shared words (naive), then by embedding similarity.
// The three numbers per message are hand-picked for teaching (how much the message is about
// money, delivery and account access). A real model outputs hundreds of unnamed numbers.

export const MESSAGES = {
  'refund my order': [0.9, 0.3, 0.1],
  'where is my parcel': [0.1, 0.9, 0.1],
  'my package has not arrived': [0.2, 0.8, 0.1],
  'reset my password': [0.1, 0.1, 0.9],
};
export const QUERY = ['I want my money back', [0.8, 0.1, 0.2]];

/** The naive way: which words do the two messages have in common? */
export function sharedWords(a, b) {
  const words = new Set(a.toLowerCase().split(' '));
  return [...new Set(b.toLowerCase().split(' '))].filter((w) => words.has(w)).sort();
}

export const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
export const length = (a) => Math.sqrt(dot(a, a));

/** How closely two arrows point the same way: 1 = same direction, 0 = at right angles. */
export const cosine = (a, b) => dot(a, b) / (length(a) * length(b));

/** Scale the arrow to length 1, keeping its direction. */
export const normalize = (a) => a.map((x) => x / length(a));

export const distance = (a, b) => Math.sqrt(a.reduce((sum, x, i) => sum + (x - b[i]) ** 2, 0));

if (import.meta.url === `file://${process.argv[1]}`) {
  const [text, q] = QUERY;
  const fmt = (x) => x.toFixed(3);
  console.log(`Query: "${text}"\n`);
  console.log('Naive: shared words');
  for (const msg of Object.keys(MESSAGES)) {
    console.log(`  ${msg.padEnd(28)} [${sharedWords(text, msg).map((w) => `'${w}'`).join(', ')}]`);
  }
  console.log('\nEmbeddings: cosine similarity, highest first');
  const ranked = Object.entries(MESSAGES).sort((x, y) => cosine(q, y[1]) - cosine(q, x[1]));
  for (const [msg, v] of ranked) console.log(`  ${msg.padEnd(28)} ${fmt(cosine(q, v))}`);

  console.log('\nAfter normalizing to length 1: dot product equals cosine, distance gives the same order');
  const qn = normalize(q);
  for (const [msg, v] of Object.entries(MESSAGES)) {
    const vn = normalize(v);
    console.log(`  ${msg.padEnd(28)} dot ${fmt(dot(qn, vn))}  distance ${fmt(distance(qn, vn))}`);
  }
}
