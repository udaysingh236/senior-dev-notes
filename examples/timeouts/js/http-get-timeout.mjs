// What Node's http.get { timeout } option limits, and the one line that makes it stop the call.
// Standard library only. Starts a small local server with two endpoints:
//   /silent  answers nothing for 6 s, then sends its answer
//   /drip    answers at once, then sends a 20-byte body one byte a second
//
//   node http-get-timeout.mjs      # about 25 s
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';

const server = http.createServer(async (req, res) => {
  if (req.url === '/silent') {
    await sleep(6000);
    if (!res.destroyed) res.end('ok');
    return;
  }
  res.writeHead(200, { 'Content-Length': '20' });
  for (let i = 0; i < 20 && !res.destroyed; i++) {
    await sleep(1000);
    res.write('.');
  }
  res.end();
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

function get(url) {
  return new Promise((resolve) => {
    // timeout: ms of silence on the socket before the 'timeout' event fires
    const req = http.get(url, { timeout: 3000 }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve(`got ${body.length} bytes, no error`));
      res.on('error', (err) => resolve(err.message));
    });
    req.on('timeout', () => req.destroy(new Error('read timeout'))); // without this line, nothing stops
    req.on('error', (err) => resolve(err.message));
  });
}

async function timed(label, url) {
  const start = performance.now();
  const outcome = await get(url);
  console.log(`   [${((performance.now() - start) / 1000).toFixed(1).padStart(5)}s] ${label}: ${outcome}`);
}

console.log('http.get(url, { timeout: 3000 }) with a handler that destroys the request');
await timed('a server silent for 6 s', base + '/silent');
await timed('a server sending 20 bytes, one a second', base + '/drip');
server.closeAllConnections();
server.close();
