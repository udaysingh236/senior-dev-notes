// The generation loop: predict, pick, append, repeat, until something says stop.
import { greedy, sample, softmax } from './next-token.mjs';
import { END, model, mulberry32 } from './toy-model.mjs';

/** Yield new tokens one at a time (streaming). The return value is the stop reason. */
function* generate(prompt, { maxTokens, temperature = 1, stop = [], seed = 0 }) {
  const tokens = [...prompt];
  const rand = mulberry32(seed);
  let text = '';
  for (let i = 0; i < maxTokens; i++) {
    const logits = model(tokens); // one forward pass
    const tok = temperature === 0 ? greedy(logits) : sample(softmax(logits, temperature), rand());
    if (tok === END) return 'end_turn'; // the model chose to finish
    tokens.push(tok); // the new token becomes part of the input
    text += tok;
    for (const s of stop) {
      if (text.includes(s)) { // the stop text itself is not sent
        const piece = tok.slice(0, tok.length - (text.length - text.indexOf(s)));
        if (piece) yield piece;
        return 'stop_sequence';
      }
    }
    yield tok;
  }
  return 'max_tokens'; // our limit, not the model's choice
}

function run(label, options) {
  const prompt = ['The', ' capital', ' of', ' France', ' is'];
  const stream = generate(prompt, options);
  const out = [];
  let step = stream.next();
  while (!step.done) {
    out.push(step.value); // an app would send each piece to the user here
    step = stream.next();
  }
  const n = out.length;
  console.log(`${label}: ${n} token${n === 1 ? '' : 's'}, stop: ${step.value}\n  '${[...prompt, ...out].join('')}'`);
}

run('greedy', { maxTokens: 12, temperature: 0 });
run('sampled, seed 1', { maxTokens: 12, temperature: 1.0, seed: 1 });
run('sampled, seed 4', { maxTokens: 12, temperature: 1.0, seed: 4 });
run("seed 4, stop at '.'", { maxTokens: 12, temperature: 1.0, seed: 4, stop: ['.'] });

// Work done to write 500 tokens after a 1,000-token prompt, counted in token positions.
const promptLen = 1000;
const answerLen = 500;
let naive = 0;
for (let i = 0; i < answerLen; i++) naive += promptLen + i; // rerun the whole text every step
const cached = promptLen + answerLen; // each token processed once (KV cache)
console.log(`naive: ${naive.toLocaleString('en-US')} positions, with a KV cache: ${cached.toLocaleString('en-US')}, ratio ${Math.floor(naive / cached)}x (rounded down)`);
