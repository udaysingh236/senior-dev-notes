// One order passes through a chain of services, one network call each. The reader sets how
// many services, how often one call fails, how often one call is slow, and how many retries
// each call gets. The sim shows how per-call failures and slow calls compound along the chain,
// compared with the same steps as function calls inside one process (a monolith).
import { clear, layer, svg, text, token, formatMs, percent } from '../../sim/svg';
import type { Rng, SimFactory } from '../../sim/types';

const NET = 1; // ms for one normal network call, including turning data into JSON and back
const WORK = 0.2; // ms of real work per step, the same in both designs
const SLOW_CALL = 50; // ms for a slow call (a lost packet resent, a pause in the callee)
const GAP = 6; // model ms between new orders in the animation
const SLOW = 12; // real ms per model ms, so a 1 ms hop is visible
const WARMUP = 4000; // orders computed at reset so the numbers start out stable
const STRIP = 40; // orders shown in the "last orders" strip

interface Order {
  id: number;
  start: number;
  hopEnds: number[]; // model time each hop finished (or failed)
  ok: boolean;
  latency: number;
  slowHit: boolean;
}

export const createChainModel: SimFactory = () => {
  let p: Record<string, number> = {};
  let rng: Rng;
  let t = 0;
  let nextId = 0;
  let nextArrival = 0;
  let live: Order[] = [];
  let recent: Order[] = [];
  let total = 0;
  let succeeded = 0;
  let latencies: number[] = [];
  let lastEvent: string | null = null;

  function makeOrder(start: number): Order {
    const n = p.services;
    const fail = p.fail / 100;
    const slow = p.slow / 100;
    let clock = start;
    let ok = true;
    let slowHit = false;
    const hopEnds: number[] = [];
    for (let i = 0; i < n && ok; i++) {
      for (let attempt = 0; ; attempt++) {
        const isSlow = rng.chance(slow);
        slowHit ||= isSlow;
        clock += (isSlow ? SLOW_CALL : NET) + WORK;
        if (!rng.chance(fail)) break; // this call worked
        if (attempt >= p.retries) {
          ok = false;
          break;
        }
      }
      hopEnds.push(clock);
    }
    return { id: nextId++, start, hopEnds, ok, latency: clock - start, slowHit };
  }

  function record(o: Order): void {
    total++;
    if (o.ok) {
      succeeded++;
      latencies.push(o.latency);
    }
    recent.push(o);
    if (recent.length > STRIP) recent.shift();
  }

  function sorted(): number[] {
    return [...latencies].sort((a, b) => a - b);
  }

  return {
    params: [
      { name: 'services', label: 'Services in the chain', min: 1, max: 10, step: 1, value: 5 },
      { name: 'fail', label: 'Calls that fail', min: 0, max: 3, step: 0.5, value: 1, unit: '%' },
      { name: 'slow', label: 'Calls that are slow (50 ms)', min: 0, max: 3, step: 0.5, value: 1, unit: '%' },
      {
        name: 'retries', label: 'Retries per call', min: 0, max: 2, step: 1, value: 0,
        format: (v) => (v === 0 ? 'none' : `${v}`),
      },
    ],

    reset(params, r) {
      p = params;
      rng = r;
      t = 0;
      nextId = 0;
      live = [];
      recent = [];
      total = 0;
      succeeded = 0;
      latencies = [];
      for (let i = 0; i < WARMUP; i++) record(makeOrder(0));
      nextArrival = 0;
      lastEvent = `${WARMUP.toLocaleString('en')} orders already run; new ones animate below.`;
    },

    step(dt) {
      t += dt / SLOW;
      while (nextArrival <= t) {
        live.push(makeOrder(nextArrival));
        nextArrival += GAP;
      }
      live = live.filter((o) => {
        const end = o.hopEnds[o.hopEnds.length - 1];
        if (end > t) return true;
        record(o);
        if (!o.ok) lastEvent = `order #${o.id} failed at service ${o.hopEnds.length} of ${p.services}`;
        else if (o.slowHit) lastEvent = `order #${o.id} hit a slow call: ${formatMs(o.latency)} instead of about ${formatMs(p.services * (NET + WORK))}`;
        return false;
      });
    },

    render(view) {
      const n = p.services;
      const base = layer(view, 'base');
      if (base.dataset.n !== String(n)) {
        clear(base);
        base.dataset.n = String(n);
        text(`one order calls ${n} service${n > 1 ? 's' : ''} in turn`, { x: 4, y: 20, 'font-size': 17, 'font-weight': 700, fill: token('--viz-ink') }, base);
        const w = 392 / n;
        for (let i = 0; i < n; i++) {
          svg('rect', { x: 4 + i * w + 2, y: 34, width: w - 4, height: 40, rx: 5, fill: token('--viz-server-soft'), stroke: token('--viz-server'), 'stroke-width': 1.5 }, base);
          text(String(i + 1), { x: 4 + i * w + w / 2, y: 60, 'font-size': 16, 'text-anchor': 'middle', fill: token('--viz-ink') }, base);
        }
        text(`last ${STRIP} orders`, { x: 4, y: 126, 'font-size': 16, fill: token('--viz-muted') }, base);
        const legend: [string, `--viz-${string}`, number][] = [['ok', '--viz-ok', 200], ['slow', '--viz-warn', 262], ['failed', '--viz-bad', 334]];
        for (const [label, tone, x] of legend) {
          svg('rect', { x, y: 114, width: 12, height: 12, rx: 2, fill: token(tone) }, base);
          text(label, { x: x + 16, y: 126, 'font-size': 14, fill: token('--viz-muted') }, base);
        }
        text('orders that succeed', { x: 4, y: 196, 'font-size': 16, fill: token('--viz-muted') }, base);
      }
      const liveLayer = layer(view, 'live');
      clear(liveLayer);
      const w = 392 / n;
      // Orders in flight: a dot in the service it is calling now.
      for (const o of live.slice(-30)) {
        let hop = o.hopEnds.findIndex((end) => end > t);
        if (hop < 0) hop = o.hopEnds.length - 1;
        const slowNow = hop >= 0 && o.hopEnds[hop] - (hop ? o.hopEnds[hop - 1] : o.start) > SLOW_CALL;
        svg('circle', {
          cx: 4 + hop * w + w / 2 + ((o.id % 5) - 2) * Math.min(7, w / 6),
          cy: 88 + (o.id % 2) * 10, r: 4,
          fill: slowNow ? token('--viz-warn') : token('--viz-flow'),
        }, liveLayer);
      }
      // Strip of recent orders.
      const cell = 392 / STRIP;
      recent.forEach((o, i) => {
        const tone = !o.ok ? '--viz-bad' : o.slowHit ? '--viz-warn' : '--viz-ok';
        svg('rect', { x: 4 + i * cell + 1, y: 136, width: cell - 2, height: 24, rx: 2, fill: token(tone as `--viz-${string}`) }, liveLayer);
      });
      // Success bars: microservices (measured) vs the same steps in one process.
      const rate = total ? succeeded / total : 1;
      const bars: [string, number, `--viz-${string}`][] = [
        ['as services', rate, rate > 0.99 ? '--viz-ok' : rate > 0.95 ? '--viz-warn' : '--viz-bad'],
        ['one process', 1, '--viz-ok'],
      ];
      bars.forEach(([label, value, tone], i) => {
        const y = 208 + i * 30;
        text(label, { x: 4, y: y + 17, 'font-size': 15, fill: token('--viz-ink') }, liveLayer);
        svg('rect', { x: 110, y, width: 216, height: 22, rx: 3, fill: token('--viz-surface'), stroke: token('--viz-stroke') }, liveLayer);
        svg('rect', { x: 110, y, width: 216 * value, height: 22, rx: 3, fill: token(tone) }, liveLayer);
        text(`${(value * 100).toFixed(1)}%`, { x: 396, y: y + 17, 'font-size': 15, 'text-anchor': 'end', fill: token('--viz-ink') }, liveLayer);
      });
    },

    stats() {
      const s = sorted();
      const q = (f: number) => (s.length ? formatMs(s[Math.min(s.length - 1, Math.floor(s.length * f))]) : '–');
      const n = p.services;
      return {
        orders: total.toLocaleString('en'),
        'succeeded': total ? percent(succeeded, total) : '–',
        'median time': q(0.5),
        'p99 time': q(0.99),
        'one process': `${formatMs(n * WORK)}, no network failures`,
        'if each call is independent': p.retries === 0 ? `(1 − ${p.fail}%) ^ ${n} = ${(Math.pow(1 - p.fail / 100, n) * 100).toFixed(1)}%` : 'retries change the formula',
      };
    },

    log: () => lastEvent,
  };
};
