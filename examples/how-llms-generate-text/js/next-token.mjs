// From scores to one token: softmax, temperature, greedy and sampling.
import { mulberry32 } from './toy-model.mjs';

const LOGITS = { ' Paris': 5, ' Lyon': 3, ' a': 2, ' known': 1 }; // after "The capital of France is"

/** Turn scores into probabilities that add up to 1. */
export function softmax(logits, temperature = 1) {
  const entries = Object.entries(logits).map(([tok, s]) => [tok, s / temperature]);
  const top = Math.max(...entries.map(([, s]) => s)); // subtract the largest so exp() never overflows
  const powers = entries.map(([tok, s]) => [tok, Math.exp(s - top)]);
  const total = powers.reduce((sum, [, p]) => sum + p, 0);
  return Object.fromEntries(powers.map(([tok, p]) => [tok, p / total]));
}

export const greedy = (probs) => Object.keys(probs).reduce((a, b) => (probs[b] > probs[a] ? b : a));

/** Weighted pick: walk the tokens, adding up chances, until we pass the random number. */
export function sample(probs, rand) {
  let running = 0;
  let tok;
  for ([tok] of Object.entries(probs)) {
    running += probs[tok];
    if (rand < running) return tok;
  }
  return tok; // guards against rounding: the total can be 0.9999999
}

const pct = (p) => `${(p * 100).toFixed(1)}%`;

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const t of [0.5, 1.0, 2.0]) {
    const probs = softmax(LOGITS, t);
    console.log(`temperature ${t.toFixed(1)}: ` + Object.entries(probs).map(([k, p]) => `${k.trim()} ${pct(p)}`).join(', '));
  }
  const probs = softmax(LOGITS);
  console.log('greedy picks:', greedy(probs).trim());
  const rand = mulberry32(42);
  const counts = Object.fromEntries(Object.keys(probs).map((k) => [k, 0]));
  for (let i = 0; i < 1000; i++) counts[sample(probs, rand())] += 1;
  console.log('1,000 samples:', Object.entries(counts).map(([k, n]) => `${k.trim()} ${n}`).join(', '));
}
