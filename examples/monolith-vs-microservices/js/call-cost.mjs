// What one "place order" costs when its three steps are function calls, and when they are
// HTTP calls to three small services on the same machine.
// Run: node call-cost.mjs
import http from 'node:http';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';

// --- The business logic. The same three functions serve both designs. ---------------------
const PRICES = { 'masala-dosa': 120, 'filter-coffee': 40 };
const menuPrice = (item) => PRICES[item];
const createOrder = (item, price) => ({ order_id: 1, item, price });
const charge = (order) => ({ paid: order.price });

// --- Design 1: a monolith. One process; each step is a function call. ----------------------
function placeOrderMonolith(item) {
  const price = menuPrice(item);
  const order = createOrder(item, price);
  return charge(order);
}

// --- Design 2: microservices. Each step lives in its own server, reached over HTTP. --------
async function serve(handlerFn) {
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk) => (raw += chunk));
    req.on('end', () => {
      const out = JSON.stringify(handlerFn(JSON.parse(raw)));
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(out);
    });
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  server.unref(); // let the process exit when the measurements are done
  return `http://127.0.0.1:${server.address().port}`;
}

const MENU = await serve((b) => ({ price: menuPrice(b.item) }));
const ORDERS = await serve((b) => createOrder(b.item, b.price));
const PAYMENTS = await serve((b) => charge(b));

async function call(url, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(2000),
  });
  return res.json();
}

async function placeOrderMicroservices(item) {
  const { price } = await call(MENU, { item });
  const order = await call(ORDERS, { item, price });
  return call(PAYMENTS, order);
}

// --- Measure both. ---------------------------------------------------------------------------
async function measure(fn, runs) {
  const times = [];
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    await fn('masala-dosa');
    times.push(performance.now() - start); // ms
  }
  times.sort((a, b) => a - b);
  return [times[Math.floor(runs / 2)], times[Math.floor(runs * 0.99)]];
}

assert.deepEqual(placeOrderMonolith('masala-dosa'), await placeOrderMicroservices('masala-dosa'));
const mono = await measure(placeOrderMonolith, 20_000);
const micro = await measure(placeOrderMicroservices, 2_000);
console.log('design'.padEnd(15) + 'median'.padStart(12) + 'p99'.padStart(12));
console.log('monolith'.padEnd(15) + `${mono[0].toFixed(4)} ms`.padStart(12) + `${mono[1].toFixed(4)} ms`.padStart(12));
console.log('microservices'.padEnd(15) + `${micro[0].toFixed(4)} ms`.padStart(12) + `${micro[1].toFixed(4)} ms`.padStart(12));
console.log(`microservices median is ${Math.round(micro[0] / mono[0]).toLocaleString('en')} times the monolith's`);
