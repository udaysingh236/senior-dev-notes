// Contrastive training sim: 8 sentences (4 pairs that mean the same) are points on a circle.
// The model is a table of 2-number word vectors; a sentence's point is the direction of the
// average of its word vectors. Each training step pulls partners together and, with negatives on,
// pushes every sentence away from the 6 others. With negatives off, everything crowds together.
// Same maths as examples/embeddings/python/contrastive.py.
import { clear, layer, svg, text, token } from '../../sim/svg';
import type { SimFactory } from '../../sim/types';

const PAIRS: [string, string][] = [
  ['refund my order', 'i want my money back'],
  ['where is my parcel', 'my package has not arrived'],
  ['reset my password', 'i forgot my login'],
  ['when do you open', 'what are your hours'],
];
const SHORT = ['refund, money', 'parcel, package', 'password, login', 'open, hours'];
const TEXTS = PAIRS.flat();
const WORDS = TEXTS.map((t) => t.split(' '));
const VOCAB = [...new Set(WORDS.flat())].sort();
const TEMPERATURE = 0.2;
const STEP_MS = 40; // one training step per 40 ms of simulated time
const MAX_STEPS = 400;
const CX = 108;
const CY = 128;
const R = 92;

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const createContrastiveModel: SimFactory = () => {
  let useNegatives = true;
  let lr = 0.05;
  let seed = 7; // the same starting point as examples/embeddings/
  let table: Record<string, [number, number]> = {};
  let steps = 0;
  let clock = 0;
  let loss = 0;
  let event: string | null = null;

  const embed = (i: number): [number, number] => {
    const ws = WORDS[i];
    return [0, 1].map((d) => ws.reduce((s, w) => s + table[w][d], 0) / ws.length) as [number, number];
  };
  const angles = () => TEXTS.map((_, i) => { const [a, b] = embed(i); return Math.atan2(b, a); });
  const sim = (th: number[], i: number, j: number) => Math.cos(th[i] - th[j]);

  function trainStep(): void {
    const vecs = TEXTS.map((_, i) => embed(i));
    const th = vecs.map(([a, b]) => Math.atan2(b, a));
    const n = TEXTS.length;
    const g = new Array(n).fill(0);
    let total = 0;
    for (let i = 0; i < n; i++) {
      const p = i ^ 1;
      const others = useNegatives ? [...Array(n).keys()].filter((j) => j !== i) : [p];
      const scores = others.map((j) => Math.cos(th[i] - th[j]) / TEMPERATURE);
      const top = Math.max(...scores);
      const exps = scores.map((s) => Math.exp(s - top));
      const z = exps.reduce((a, b) => a + b, 0);
      const pk = others.indexOf(p);
      total += useNegatives ? -Math.log(exps[pk] / z) : 1 - Math.cos(th[i] - th[p]);
      others.forEach((j, k) => {
        const dScore = useNegatives ? (exps[k] / z - (j === p ? 1 : 0)) / TEMPERATURE : -1;
        const s = Math.sin(th[i] - th[j]);
        g[i] += dScore * -s;
        g[j] += dScore * s;
      });
    }
    const grads: Record<string, [number, number]> = Object.fromEntries(VOCAB.map((w) => [w, [0, 0]]));
    vecs.forEach(([a, b], i) => {
      const r2 = a * a + b * b;
      for (const w of WORDS[i]) {
        grads[w][0] += (g[i] * (-b / r2)) / WORDS[i].length;
        grads[w][1] += (g[i] * (a / r2)) / WORDS[i].length;
      }
    });
    for (const w of VOCAB) {
      table[w][0] -= lr * grads[w][0];
      table[w][1] -= lr * grads[w][1];
    }
    loss = total / n;
  }

  function averages(): { partners: number; unrelated: number } {
    const th = angles();
    let ps = 0;
    let us = 0;
    let uc = 0;
    for (let i = 0; i < TEXTS.length; i++) {
      for (let j = i + 1; j < TEXTS.length; j++) {
        if (j === (i ^ 1)) ps += sim(th, i, j);
        else { us += sim(th, i, j); uc += 1; }
      }
    }
    return { partners: ps / PAIRS.length, unrelated: us / uc };
  }

  function shape(k: number, x: number, y: number, hollow: boolean, parent: Element): void {
    const attrs = {
      'stroke-width': 2,
      stroke: token('--viz-flow'),
      fill: hollow ? token('--viz-surface') : token('--viz-flow-soft'),
    };
    const s = 7;
    if (k === 0) svg('circle', { cx: x, cy: y, r: s, ...attrs }, parent);
    else if (k === 1) svg('rect', { x: x - s, y: y - s, width: 2 * s, height: 2 * s, ...attrs }, parent);
    else if (k === 2) svg('polygon', { points: `${x},${y - s - 1} ${x + s + 1},${y + s} ${x - s - 1},${y + s}`, ...attrs }, parent);
    else svg('polygon', { points: `${x},${y - s - 2} ${x + s + 2},${y} ${x},${y + s + 2} ${x - s - 2},${y}`, ...attrs }, parent);
  }

  function restart(): void {
    const rand = mulberry32(seed);
    table = Object.fromEntries(VOCAB.map((w) => [w, [rand() * 2 - 1, rand() * 2 - 1]]));
    steps = 0;
    clock = 0;
    loss = 0;
    event = `start ${seed - 6}, ` + (useNegatives
      ? 'negatives on: each sentence is pulled to its partner and pushed from the 6 others'
      : 'negatives off: each sentence is only pulled toward its partner');
  }

  return {
    params: [
      { name: 'neg', label: 'Negatives', min: 0, max: 1, step: 1, value: 1, format: (v) => (v ? 'on: push the others away' : 'off: only pull partners') },
      { name: 'lr', label: 'Step size', min: 0.01, max: 0.2, step: 0.01, value: 0.05, format: (v) => v.toFixed(2) },
    ],

    reset(params) {
      useNegatives = params.neg === 1;
      lr = params.lr;
      seed = 7;
      restart();
    },

    step(dt) {
      if (steps >= MAX_STEPS) return;
      clock += dt;
      while (clock >= STEP_MS && steps < MAX_STEPS) {
        clock -= STEP_MS;
        trainStep();
        steps += 1;
      }
      if (steps === MAX_STEPS) {
        const { partners, unrelated } = averages();
        event = `${MAX_STEPS} steps done: partners ${partners.toFixed(2)}, unrelated ${unrelated.toFixed(2)}`;
      }
    },

    render(view) {
      const bg = layer(view, 'static');
      if (!bg.childElementCount) {
        svg('circle', { cx: CX, cy: CY, r: R, fill: 'none', 'stroke-width': 1.5, stroke: token('--viz-stroke') }, bg);
        svg('circle', { cx: CX, cy: CY, r: 3, fill: token('--viz-muted') }, bg);
        text('each point = one sentence', { x: 4, y: 18, 'font-size': 15, fill: token('--viz-muted') }, bg);
        text('pair', { x: 222, y: 52, 'font-size': 15, fill: token('--viz-muted') }, bg);
        text('similarity', { x: 396, y: 52, 'font-size': 15, 'text-anchor': 'end', fill: token('--viz-muted') }, bg);
        SHORT.forEach((label, k) => {
          shape(k, 230, 82 + k * 40, false, bg);
          text(label, { x: 242, y: 88 + k * 40, 'font-size': 14, fill: token('--viz-ink') }, bg);
        });
      }
      const g = layer(view, 'dyn');
      clear(g);
      const th = angles();
      // Thin lines join partners; filled = first sentence, hollow = its partner.
      PAIRS.forEach((_, k) => {
        const [a, b] = [th[2 * k], th[2 * k + 1]];
        svg('line', { x1: CX + R * Math.cos(a), y1: CY - R * Math.sin(a), x2: CX + R * Math.cos(b), y2: CY - R * Math.sin(b),
          'stroke-width': 1.2, 'stroke-dasharray': '3 3', stroke: token('--viz-muted') }, g);
      });
      TEXTS.forEach((_, i) => shape(i >> 1, CX + R * Math.cos(th[i]), CY - R * Math.sin(th[i]), i % 2 === 1, g));
      PAIRS.forEach((_, k) => {
        const s = sim(th, 2 * k, 2 * k + 1);
        text(s.toFixed(2), { x: 399, y: 88 + k * 40, 'font-size': 15, 'text-anchor': 'end', 'font-family': 'var(--sl-font-mono)',
          fill: s > 0.9 ? token('--viz-ok') : token('--viz-ink') }, g);
      });
      const { unrelated } = averages();
      text(`unrelated: ${unrelated.toFixed(2)}`, { x: 222, y: 246, 'font-size': 16, 'font-family': 'var(--sl-font-mono)',
        fill: unrelated > 0.6 ? token('--viz-bad') : token('--viz-ink') }, g);
    },

    stats() {
      const { partners, unrelated } = averages();
      return {
        'training steps': `${steps} of ${MAX_STEPS}`,
        'partners (avg)': partners.toFixed(2),
        'unrelated (avg)': unrelated.toFixed(2),
        loss: steps ? loss.toFixed(3) : '–',
      };
    },

    log: () => event,

    actions: [
      { label: 'New starting point', run() { seed += 1; restart(); } },
    ],
  };
};
