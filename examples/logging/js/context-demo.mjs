// Why a global variable cannot carry the request ID, and AsyncLocalStorage can.
// Two requests are handled at the same time. While one waits for Payments, Node works on the
// other. With one global variable, the second request overwrites the first one's ID, and the
// first request's line carries the wrong ID. With AsyncLocalStorage each request sees its own.
// Run: node context-demo.mjs   (Node 20+, no dependencies)
import { AsyncLocalStorage } from 'node:async_hooks';
import { setTimeout as sleep } from 'node:timers/promises';

let currentRequestId = '-'; // one global for the whole program
const requestContext = new AsyncLocalStorage();

async function handleWithGlobal(rid, paymentWaitMs) {
  currentRequestId = rid; // set when the request arrives
  await sleep(paymentWaitMs); // waits for Payments; the other request runs meanwhile
  console.log(`  request ${rid} writes a line tagged ${currentRequestId}`);
}

function handleWithContext(rid, paymentWaitMs) {
  return requestContext.run({ requestId: rid }, async () => { // set when the request arrives
    await sleep(paymentWaitMs);
    console.log(`  request ${rid} writes a line tagged ${requestContext.getStore().requestId}`);
  });
}

console.log('One global variable:');
// req-7f3a arrives first and waits 20 ms; req-9c21 arrives next and waits 10 ms.
await Promise.all([handleWithGlobal('req-7f3a', 20), handleWithGlobal('req-9c21', 10)]);
console.log('A context variable (AsyncLocalStorage):');
await Promise.all([handleWithContext('req-7f3a', 20), handleWithContext('req-9c21', 10)]);
