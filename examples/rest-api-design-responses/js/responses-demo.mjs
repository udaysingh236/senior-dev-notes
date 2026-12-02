// What a client does with a response: three small demos, no dependencies.
//
// 1. Status codes and Problem Details: decide the next action from the status and the problem type.
// 2. Changing responses: a strict decoder and a tolerant decoder read an order with a new status.
// 3. Lists: offset and cursor pagination while orders are added and deleted between pages.
//
// Run: node responses-demo.mjs

// 1. What to do next ------------------------------------------------------------------------

const RETRY_LATER = new Set([429, 503]); // wait (Retry-After), then send the same request
const RETRY_IF_IDEMPOTENT = new Set([502, 504]); // the server behind the gateway may have done the work
const READ_AGAIN = new Set([409, 412]); // the data changed: read it again, redo the change
const FIX_REQUEST = new Set([400, 404, 405, 415, 422]);

/** Decide what a client program does next. Branch on numbers and on problem.type, never on text. */
function nextAction(status, idempotent, problem = null) {
  if (status >= 200 && status < 300) return 'done';
  if (RETRY_LATER.has(status)) return 'wait, then retry';
  if (RETRY_IF_IDEMPOTENT.has(status)) {
    return idempotent ? 'wait, then retry' : 'do not resend; check what happened';
  }
  if (READ_AGAIN.has(status)) return 'read again, redo the change';
  if (status === 401) return 'get new credentials';
  if (FIX_REQUEST.has(status)) {
    const kind = (problem?.type ?? '').split('/').pop();
    return kind ? `fix the request (${kind})` : 'fix the request';
  }
  if (status === 403 || status === 410) return 'stop';
  return status >= 500 ? 'retry later' : 'stop';
}

// 2. A new value in an old app ----------------------------------------------------------------

const STATUSES = ['pending', 'paid', 'shipped'];

function decodeStrict(text) {
  const order = JSON.parse(text);
  if (!STATUSES.includes(order.status)) {
    throw new Error(`'${order.status}' is not a valid Status`); // like a closed enum in Kotlin or Swift
  }
  return order;
}

function decodeTolerant(text) {
  const order = JSON.parse(text);
  if (!STATUSES.includes(order.status)) order.status = 'unknown'; // show "other", keep going
  return order;
}

// 3. Lists in pages ---------------------------------------------------------------------------

const offsetPage = (orders, offset, limit) => orders.slice(offset, offset + limit);

// Newest first, so "after order 9005" means "IDs smaller than 9005".
// A database does this with an index: WHERE id < 9005 ORDER BY id DESC LIMIT 2.
const cursorPage = (orders, after, limit) =>
  (after === null ? orders : orders.filter((o) => o < after)).slice(0, limit);

const show = (list) => `[${list.join(', ')}]`;

console.log('1. What to do next');
const responses = [
  ['POST /payments', 201, false, null],
  ['POST /payments', 422, false, { type: 'https://api.example.in/problems/invalid-amount' }],
  ['PUT /products/42', 412, true, { type: 'https://api.example.in/problems/stale-version' }],
  ['GET /orders/9001', 503, true, null],
  ['GET /orders/9001', 504, true, null],
  ['POST /payments', 504, false, null],
  ['GET /orders/9999', 404, true, null],
];
for (const [request, status, idempotent, problem] of responses) {
  console.log(`   ${request.padEnd(18)} ${status} -> ${nextAction(status, idempotent, problem)}`);
}

console.log("2. The server adds status 'on_hold'");
const newOrder = '{"id": "9001", "status": "on_hold", "total": 1199}';
try {
  decodeStrict(newOrder);
} catch (err) {
  console.log(`   strict decoder:   error: ${err.message}   <- the whole order fails`);
}
console.log(`   tolerant decoder: status = ${decodeTolerant(newOrder).status}, total = 1199`);

console.log('3. Pages of 2, newest first; order 9007 arrives after page 1');
let orders = [9006, 9005, 9004, 9003, 9002, 9001];
let page1 = offsetPage(orders, 0, 2);
console.log(`   page 1: ${show(page1)}`);
orders.unshift(9007);
console.log(`   offset=2: ${show(offsetPage(orders, 2, 2))}   <- 9005 again`);
console.log(`   after=${page1.at(-1)}: ${show(cursorPage(orders, page1.at(-1), 2))}`);

console.log('   Same start; order 9006 is deleted after page 1');
orders = [9006, 9005, 9004, 9003, 9002, 9001];
page1 = offsetPage(orders, 0, 2);
orders = orders.filter((o) => o !== 9006);
console.log(`   offset=2: ${show(offsetPage(orders, 2, 2))}   <- 9004 skipped`);
console.log(`   after=${page1.at(-1)}: ${show(cursorPage(orders, page1.at(-1), 2))}`);
