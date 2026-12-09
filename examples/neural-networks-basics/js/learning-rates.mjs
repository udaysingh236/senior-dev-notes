// Same 75 training emails, same one neuron, three learning rates side by side.
// Run: node learning-rates.mjs
import { DATA } from './load-emails.mjs';

const EPOCHS_TO_SHOW = [1, 2, 3, 10, 100, 2000];
const sigmoid = (z) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z))); // no overflow

function train(learningRate) {
  let w = [0, 0, 0], b = 0;
  const shown = {}, n = DATA.train.length;
  for (let epoch = 1; epoch <= 2000; epoch++) {
    const gradW = [0, 0, 0];
    let gradB = 0, loss = 0;
    for (const [l, m, k, y] of DATA.train) {
      const x = [l, m, k];
      let p = sigmoid(w.reduce((s, wi, i) => s + wi * x[i], 0) + b);
      p = Math.min(Math.max(p, 1e-12), 1 - 1e-12); // guard the logarithm
      loss += -Math.log(y ? p : 1 - p);
      for (let i = 0; i < 3; i++) gradW[i] += (p - y) * x[i];
      gradB += p - y;
    }
    w = w.map((wi, i) => wi - (learningRate * gradW[i]) / n);
    b -= (learningRate * gradB) / n;
    if (EPOCHS_TO_SHOW.includes(epoch)) shown[epoch] = loss / n;
  }
  return shown;
}

const rates = [0.005, 0.05, 1.0];
const runs = Object.fromEntries(rates.map((lr) => [lr, train(lr)]));
console.log('epoch  ' + rates.map((lr) => `lr ${String(lr).padEnd(8)}`).join(''));
for (const epoch of EPOCHS_TO_SHOW) {
  console.log(String(epoch).padStart(5) + '  ' + rates.map((lr) => runs[lr][epoch].toFixed(3).padEnd(11)).join(''));
}
