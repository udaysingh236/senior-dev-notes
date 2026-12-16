// A module boundary that can stay in-process or move behind the network without the caller
// changing. This is the core habit of a modular monolith: the orders code talks to payments
// only through one interface, so payments can later become its own service.
// Run: node boundary.mjs
import http from 'node:http';
import { performance } from 'node:perf_hooks';

class PaymentsUnavailable extends Error {}

/** Payments as a module inside the same process: a plain function call. */
class LocalPayments {
  async charge(orderId, amount) {
    return `pay-${orderId}`;
  }
}

/** Payments as a separate service. Same method, but now it can be slow or fail. */
class HttpPayments {
  constructor(baseUrl, timeoutMs = 500) {
    this.baseUrl = baseUrl;
    this.timeoutMs = timeoutMs;
  }

  async charge(orderId, amount) {
    try {
      const res = await fetch(`${this.baseUrl}/charge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId, amount }),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      return (await res.json()).payment_id;
    } catch (err) {
      throw new PaymentsUnavailable(err.message);
    }
  }
}

/** Orders code. It knows the interface, not where payments runs. */
async function placeOrder(payments, orderId, amount) {
  try {
    return `order ${orderId} paid with ${await payments.charge(orderId, amount)}`;
  } catch (err) {
    if (err instanceof PaymentsUnavailable) return `order ${orderId} saved as 'payment pending'`;
    throw err;
  }
}

// --- A payments service to call, with a switch to make it slow. ------------------------------
const slow = { ms: 0 };
const server = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => (raw += chunk));
  req.on('end', () => {
    const body = JSON.parse(raw);
    setTimeout(() => res.end(JSON.stringify({ payment_id: `pay-${body.order_id}` })), slow.ms);
  });
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const remote = new HttpPayments(`http://127.0.0.1:${server.address().port}`, 500);

const cases = [
  ['in-process', new LocalPayments(), 0],
  ['over HTTP, healthy', remote, 0],
  ['over HTTP, takes 2 s', remote, 2000],
];
let orderId = 101;
for (const [name, payments, delay] of cases) {
  slow.ms = delay;
  const start = performance.now();
  const result = await placeOrder(payments, orderId++, 120);
  const took = performance.now() - start;
  console.log(name.padEnd(22) + `${took.toFixed(2)} ms`.padStart(12) + `   ${result}`);
}
server.closeAllConnections();
server.close();
