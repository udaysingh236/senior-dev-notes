// The recipe app's whole request path as a chain of parts with fixed capacities: app servers,
// a cache, primary databases (one per shard) and read replicas. The reader sets the traffic and
// how many of each part there are, and sees which part is the bottleneck. Each part has a small
// queue: work beyond its capacity waits, and work that would wait more than 2 s is turned away.
import { clear, layer, svg, text, token, formatMs, stamp } from '../../sim/svg';
import type { Rng, SimFactory, SimModel } from '../../sim/types';

const APP_CAP = 200; // requests a second per 4-core app server (20 ms each)
const DB_CAP = 1000; // requests a second per database machine (4 ms each)
const CACHE_CAP = 100_000; // a cache node handles far more simple reads than a database
const APP_MS = 20;
const DB_MS = 4;
const READ_SHARE = 0.9;
const MAX_WAIT_S = 2; // work that would wait longer than this is turned away
const SMOOTH = 0.03; // how fast the displayed rates follow the real ones each tick
const BAR_W = 190; // bars span x 150..340 for 0..125% of capacity

interface Part {
  key: string;
  label: string;
  cap: number; // total capacity, requests a second
  queue: number; // requests waiting
  inRate: number; // smoothed arrivals a second
}

type Tone = `--viz-${string}`;

export const createBottleneckModel: SimFactory = () => {
  let p: Record<string, number> = {};
  let rng: Rng;
  let t = 0;
  let wobble = 1;
  let spikeUntil = -1;
  let parts: Part[] = [];
  let arrivedRate = 0;
  let droppedRate = 0;
  let lastBottleneck = '';
  let lastEvent: string | null = null;

  const part = (key: string) => parts.find((x) => x.key === key)!;

  function build(): void {
    const shards = p.shards;
    parts = [
      { key: 'app', label: `app servers ×${p.apps}`, cap: p.apps * APP_CAP, queue: 0, inRate: 0 },
      { key: 'cache', label: p.cache > 0 ? `cache (answers ${p.cache}%)` : 'cache (none)', cap: CACHE_CAP, queue: 0, inRate: 0 },
      { key: 'primary', label: shards > 1 ? `primaries ×${shards}` : 'primary database', cap: shards * DB_CAP, queue: 0, inRate: 0 },
      { key: 'replicas', label: p.replicas > 0 ? `replicas ×${p.replicas * shards}` : 'replicas (none)', cap: p.replicas * shards * DB_CAP, queue: 0, inRate: 0 },
    ];
  }

  /** Feeds `amount` requests into a part for one tick; returns [done, dropped]. */
  function pass(x: Part, amount: number, dtS: number): [number, number] {
    x.inRate += (amount / dtS - x.inRate) * SMOOTH;
    if (x.cap === 0) return [0, amount];
    x.queue += amount;
    const done = Math.min(x.queue, x.cap * dtS);
    x.queue -= done;
    const limit = x.cap * MAX_WAIT_S;
    const dropped = Math.max(0, x.queue - limit);
    x.queue -= dropped;
    return [done, dropped];
  }

  const util = (x: Part) => (x.cap === 0 ? 0 : x.inRate / x.cap);

  function partTime(x: Part, workMs: number): number {
    if (x.cap === 0) return 0;
    const u = Math.min(util(x), 0.98);
    return workMs / (1 - u) + (x.queue / x.cap) * 1000;
  }

  function bottleneck(): Part {
    return parts.filter((x) => x.cap > 0 && x.inRate > 0).reduce((a, b) => (util(b) > util(a) ? b : a), parts[0]);
  }

  function tone(u: number): Tone {
    return u >= 1 ? '--viz-bad' : u >= 0.7 ? '--viz-warn' : '--viz-ok';
  }

  const model: SimModel = {
    params: [
      { name: 'traffic', label: 'Traffic', min: 100, max: 12000, step: 100, value: 600, unit: 'req/s' },
      { name: 'apps', label: 'App servers (200 req/s each)', min: 1, max: 80, step: 1, value: 2 },
      { name: 'cache', label: 'Cache answers', min: 0, max: 95, step: 5, value: 0, unit: '%', format: (v) => (v === 0 ? 'no cache' : `${v}% of reads`) },
      { name: 'replicas', label: 'Read replicas per primary', min: 0, max: 6, step: 1, value: 0, format: (v) => (v === 0 ? 'none' : `${v}`) },
      { name: 'shards', label: 'Shards (primaries)', min: 1, max: 4, step: 1, value: 1 },
    ],

    reset(params: Record<string, number>, r: Rng) {
      p = params;
      rng = r;
      t = 0;
      wobble = 1;
      spikeUntil = -1;
      build();
      // Start from the steady state so the bars do not have to climb from zero.
      for (const x of parts) x.inRate = 0;
      arrivedRate = p.traffic;
      droppedRate = 0;
      lastBottleneck = '';
      lastEvent = 'Traffic is arriving; watch which bar turns red.';
      for (let i = 0; i < 400; i++) model.step(20);
      t = 0;
    },

    step(dt: number) {
      const dtS = dt / 1000;
      t += dt;
      // Traffic wanders a few percent around the slider value and is pulled back towards it.
      wobble = Math.min(1.08, Math.max(0.92, wobble + (1 - wobble) * 0.02 + rng.range(-0.004, 0.004)));
      const spike = t < spikeUntil ? 2 : 1;
      const arriving = p.traffic * wobble * spike * dtS;

      const [appDone, appDrop] = pass(part('app'), arriving, dtS);
      const reads = appDone * READ_SHARE;
      const writes = appDone - reads;
      const [cacheDone, cacheDrop] = pass(part('cache'), reads, dtS);
      const misses = cacheDone * (1 - p.cache / 100);
      const hasReplicas = p.replicas > 0;
      const [, primaryDrop] = pass(part('primary'), writes + (hasReplicas ? 0 : misses), dtS);
      const [, replicaDrop] = hasReplicas ? pass(part('replicas'), misses, dtS) : (pass(part('replicas'), 0, dtS), [0, 0]);

      const dropped = appDrop + cacheDrop + primaryDrop + replicaDrop;
      arrivedRate += (arriving / dtS - arrivedRate) * SMOOTH;
      droppedRate += (dropped / dtS - droppedRate) * SMOOTH;

      const b = bottleneck();
      if (util(b) >= 0.7 && b.key !== lastBottleneck) {
        if (lastBottleneck) lastEvent = `${stamp(t)} bottleneck moved: ${part(lastBottleneck).label} → ${b.label}`;
        else lastEvent = `${stamp(t)} bottleneck: ${b.label} (${Math.round(util(b) * 100)}% busy)`;
        lastBottleneck = b.key;
      }
    },

    render(view: SVGSVGElement) {
      const base = layer(view, 'base');
      if (!base.dataset.drawn) {
        base.dataset.drawn = '1';
        text('how busy each part is', { x: 4, y: 20, 'font-size': 16, 'font-weight': 700, fill: token('--viz-ink') }, base);
        // 70% and 100% guide lines on the bar scale.
        for (const [u, label] of [[0.7, '70%'], [1, '100%']] as [number, string][]) {
          const x = 150 + (u / 1.25) * BAR_W;
          svg('line', { x1: x, y1: 30, x2: x, y2: 214, stroke: token('--viz-muted'), 'stroke-width': 1, 'stroke-dasharray': '3 4' }, base);
          text(label, { x, y: 226, 'font-size': 12, 'text-anchor': 'middle', fill: token('--viz-muted') }, base);
        }
      }
      const live = layer(view, 'live');
      clear(live);
      text(`traffic ${Math.round(arrivedRate).toLocaleString('en')} req/s`, { x: 396, y: 20, 'font-size': 14, 'text-anchor': 'end', fill: token('--viz-flow') }, live);
      const b = bottleneck();
      parts.forEach((x, i) => {
        const y = 38 + i * 44;
        const u = util(x);
        const isB = x === b && u >= 0.7;
        text(x.label, { x: 4, y: y + 14, 'font-size': 13, 'font-weight': isB ? 700 : 400, fill: token('--viz-ink') }, live);
        const sub = x.cap === 0 ? 'not running' : `${Math.round(x.inRate).toLocaleString('en')} / ${x.cap.toLocaleString('en')}`;
        text(sub, { x: 4, y: y + 31, 'font-size': 12, fill: token('--viz-muted') }, live);
        svg('rect', { x: 150, y: y + 4, width: BAR_W, height: 22, rx: 3, fill: token('--viz-surface'), stroke: token('--viz-stroke') }, live);
        if (x.cap > 0) {
          const w = (Math.min(1.25, u) / 1.25) * BAR_W;
          svg('rect', { x: 150, y: y + 4, width: w, height: 22, rx: 3, fill: token(tone(u)) }, live);
          text(u > 1.25 ? '>125%' : `${Math.round(u * 100)}%`, { x: 396, y: y + 20, 'font-size': 12, 'text-anchor': 'end', fill: token('--viz-ink') }, live);
          // Waiting work, as up to 10 small blocks (each one tenth of the 2 s limit).
          const waitS = x.queue / x.cap;
          const blocks = Math.min(10, Math.round((waitS / MAX_WAIT_S) * 10));
          for (let k = 0; k < blocks; k++) {
            svg('rect', { x: 152 + k * 11, y: y + 29, width: 9, height: 6, rx: 1, fill: token('--viz-warn') }, live);
          }
        }
      });
      const servedShare = arrivedRate > 0 ? Math.max(0, 1 - droppedRate / arrivedRate) : 1;
      text('requests served', { x: 4, y: 252, 'font-size': 14, fill: token('--viz-ink') }, live);
      svg('rect', { x: 150, y: 238, width: BAR_W, height: 22, rx: 3, fill: token('--viz-surface'), stroke: token('--viz-stroke') }, live);
      svg('rect', { x: 150, y: 238, width: BAR_W * servedShare, height: 22, rx: 3, fill: token(servedShare > 0.99 ? '--viz-ok' : servedShare > 0.9 ? '--viz-warn' : '--viz-bad') }, live);
      text(`${(servedShare * 100).toFixed(servedShare > 0.995 ? 0 : 1)}%`, { x: 396, y: 254, 'font-size': 12, 'text-anchor': 'end', fill: token('--viz-ink') }, live);
    },

    stats() {
      const b = bottleneck();
      const missTime = partTime(part('app'), APP_MS) + partTime(p.replicas > 0 ? part('replicas') : part('primary'), DB_MS);
      return {
        arriving: `${Math.round(arrivedRate).toLocaleString('en')} req/s`,
        'turned away': `${Math.round(droppedRate).toLocaleString('en')} req/s`,
        bottleneck: util(b) >= 0.7 ? `${b.label}, ${Math.round(util(b) * 100)}% busy` : 'none: every part under 70%',
        'time for a read the cache misses': formatMs(missTime),
        'writes on each primary': `${Math.round((Math.min(arrivedRate, part('app').cap) * (1 - READ_SHARE)) / p.shards).toLocaleString('en')} req/s`,
      };
    },

    log: () => lastEvent,

    actions: [
      {
        label: 'Double the traffic for 5 s',
        run() {
          spikeUntil = t + 5000;
          lastEvent = `${stamp(t)} traffic doubled for 5 s`;
        },
      },
    ],
  };
  return model;
};
