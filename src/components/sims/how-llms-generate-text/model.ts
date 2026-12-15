// Generation loop sim: a toy model writes after "The capital of France is", one token per step.
// Each step shows the chances for the next token at the chosen temperature, then the pick.
// Temperature 0 is greedy (always the top choice) and falls into a loop; sampling varies and
// usually ends with the end token. The scores match examples/how-llms-generate-text/.
import { clear, layer, svg, text, token } from '../../sim/svg';
import type { SimFactory } from '../../sim/types';

const END = '<end>';
const PROMPT = ['The', ' capital', ' of', ' France', ' is'];
const NEXT: Record<string, Record<string, number>> = {
  ' is': { ' Paris': 5, ' Lyon': 3, ' a': 2, ' known': 1 },
  ' Paris': { '.': 3, ' in': 1 },
  ' Lyon': { '.': 2.5, ' in': 1.5 },
  ' a': { ' city': 2, ' big': 1.5 },
  ' big': { ' city': 3 },
  ' city': { '.': 2, ' in': 2.2 },
  ' in': { ' France': 2, ' Europe': 1.6 },
  ' France': { '.': 3, ' is': 1 },
  ' Europe': { '.': 3 },
  ' known': { ' for': 3 },
  ' for': { ' art': 2, ' food': 1.8 },
  ' art': { '.': 2.5, ' and': 1.2 },
  ' food': { '.': 2.5, ' and': 1.2 },
  ' and': { ' food': 1.5, ' art': 1.5 },
  '.': { ' It': 2, [END]: 1.6 },
  ' It': { ' is': 3, ' has': 1 },
  ' has': { ' art': 1.5, ' food': 1.5 },
};
const STEP_MS = 900; // one token per 0.9 s of simulated time
const PICK_AT = 500; // the pick is highlighted after 0.5 s

function softmax(scores: Record<string, number>, t: number): [string, number][] {
  const e = Object.entries(scores);
  if (t === 0) {
    const best = e.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
    return e.map(([k]) => [k, k === best ? 1 : 0]);
  }
  const top = Math.max(...e.map(([, s]) => s));
  const pw = e.map(([k, s]) => [k, Math.exp((s - top) / t)] as [string, number]);
  const sum = pw.reduce((a, [, p]) => a + p, 0);
  return pw.map(([k, p]) => [k, p / sum]);
}

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const show = (tok: string) => (tok === END ? '<end>' : tok.replace(/^ /, '␣'));

export const createGenerateModel: SimFactory = () => {
  let temp = 1;
  let maxTokens = 20;
  let baseSeed = 1;
  let roll = 0;
  let rand = mulberry32(1);
  let tokens: string[] = [];
  let written = 0;
  let clock = 0;
  let probs: [string, number][] = [];
  let pick: string | null = null;
  let stop: string | null = null;
  let lastP = 0;
  let event: string | null = null;

  function choose(): void {
    probs = softmax(NEXT[tokens.at(-1)!], temp);
    if (temp === 0) pick = probs.find(([, p]) => p === 1)![0];
    else {
      const r = rand();
      let run = 0;
      pick = probs[probs.length - 1][0];
      for (const [k, p] of probs) {
        run += p;
        if (r < run) { pick = k; break; }
      }
    }
    lastP = probs.find(([k]) => k === pick)![1];
  }

  function restart(): void {
    rand = mulberry32(baseSeed + roll * 7919);
    tokens = [...PROMPT];
    written = 0;
    clock = 0;
    stop = null;
    choose();
    event = temp === 0 ? 'temperature 0: always the top choice (greedy)' : `temperature ${temp}: a weighted roll each step${roll ? `, roll ${roll + 1}` : ''}`;
  }

  function advance(): void {
    if (stop) return;
    const p = pick!;
    const pct = `${Math.round(lastP * 100)}%`;
    if (p === END) {
      stop = 'end_turn';
      event = `step ${written + 1}: picked <end> (${pct}). stop reason: end_turn`;
      return;
    }
    tokens.push(p);
    written += 1;
    event = `step ${written}: after '${show(tokens.at(-2)!)}' picked '${show(p)}' (${pct})`;
    if (written >= maxTokens) {
      stop = 'max_tokens';
      event += `. Limit of ${maxTokens} reached: stop reason max_tokens`;
      return;
    }
    choose();
  }

  function wrap(words: { t: string; gen: boolean }[], width: number): { t: string; gen: boolean }[][] {
    const lines: { t: string; gen: boolean }[][] = [[]];
    let len = 0;
    for (const w of words) {
      if (len + w.t.length > width && len > 0) { lines.push([]); len = 0; }
      lines.at(-1)!.push(len === 0 ? { ...w, t: w.t.replace(/^ /, '') } : w);
      len += w.t.length;
    }
    return lines;
  }

  return {
    params: [
      { name: 'temp', label: 'Temperature', min: 0, max: 2, step: 0.1, value: 1, format: (v) => (v === 0 ? '0 (greedy)' : v.toFixed(1)) },
      { name: 'max', label: 'max_tokens', min: 6, max: 30, step: 2, value: 20 },
    ],

    reset(params, rng) {
      temp = Math.round(params.temp * 10) / 10;
      maxTokens = params.max;
      baseSeed = rng.int(1, 1_000_000);
      roll = 0;
      restart();
    },

    step(dt) {
      if (stop) return;
      clock += dt;
      if (clock >= STEP_MS) {
        clock -= STEP_MS;
        advance();
      }
    },

    render(view) {
      const g = layer(view, 'dyn');
      clear(g);
      const ink = token('--viz-ink');
      const mono = 'var(--sl-font-mono)';
      // The text so far: prompt in ink, generated tokens in blue.
      text('the text so far', { x: 4, y: 18, 'font-size': 15, fill: token('--viz-muted') }, g);
      const lines = wrap(tokens.map((t, i) => ({ t, gen: i >= PROMPT.length })), 32).slice(-4);
      lines.forEach((line, li) => {
        const el = text('', { x: 4, y: 44 + li * 24, 'font-size': 18, 'font-family': mono, fill: ink }, g);
        for (const w of line) {
          const span = svg('tspan', { fill: w.gen ? token('--viz-flow') : ink, 'font-weight': w.gen ? 700 : 400 }, el);
          span.textContent = w.t.replace(/ /g, ' ');
        }
      });
      // The chances for the next token.
      const y0 = 150;
      if (stop) {
        text(`stopped: ${stop}`, { x: 4, y: y0 + 6, 'font-size': 19, 'font-weight': 700, fill: stop === 'end_turn' ? token('--viz-ok') : token('--viz-warn') }, g);
        text(stop === 'end_turn' ? 'the model picked the end token' : `our limit of ${maxTokens} tokens cut it off`, { x: 4, y: y0 + 32, 'font-size': 16, fill: token('--viz-muted') }, g);
        return;
      }
      text(`next token after '${show(tokens.at(-1)!)}'`, { x: 4, y: y0 - 8, 'font-size': 15, fill: token('--viz-muted') }, g);
      const picked = clock >= PICK_AT;
      [...probs].sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(([k, p], i) => {
        const y = y0 + 6 + i * 36;
        const isPick = picked && k === pick;
        text(show(k), { x: 104, y: y + 20, 'font-size': 17, 'font-family': mono, 'text-anchor': 'end', fill: ink }, g);
        svg('rect', { x: 112, y, width: Math.max(3, p * 220), height: 26, rx: 3, 'stroke-width': 1.5,
          fill: token(isPick ? '--viz-ok-soft' : '--viz-flow-soft'), stroke: token(isPick ? '--viz-ok' : '--viz-flow') }, g);
        text(`${p < 0.01 && p > 0 ? '<1' : Math.round(p * 100)}%${isPick ? ' ✓' : ''}`, { x: 120 + Math.max(3, p * 220), y: y + 20, 'font-size': 16, 'font-family': mono, fill: isPick ? token('--viz-ok') : ink }, g);
      });
    },

    stats() {
      return {
        'tokens written': `${written} of ${maxTokens}`,
        'chance of last pick': written || stop ? `${Math.round(lastP * 100)}%` : '–',
        'stop reason': stop ?? 'still writing',
      };
    },

    log: () => event,

    actions: [
      { label: 'Roll again', run() { roll += 1; restart(); } },
    ],
  };
};
