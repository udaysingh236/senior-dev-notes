// Three ways to keep a login when a load balancer spreads clicks over several app servers.
// Run: node sessions.mjs
// The "servers" are objects in one process so the demo needs no network; each object's Map
// stands for that server's private memory.
import { createHmac, timingSafeEqual } from 'node:crypto';

// 1. Naive: each server keeps sessions in its own memory.
class MemoryServer {
  constructor(name) {
    this.name = name;
    this.sessions = new Map(); // session id -> user, visible to THIS server only
  }
  login(user) {
    const sessionId = `s${this.sessions.size + 1}-${user}`;
    this.sessions.set(sessionId, user);
    return sessionId; // the browser keeps this in a cookie
  }
  whoami(cookie) {
    return this.sessions.get(cookie) ?? null; // null on every other server
  }
}

// 2. Correct: every server reads one shared store (Redis or a database table in production).
class SharedStoreServer {
  constructor(name, store) {
    this.name = name;
    this.store = store; // the SAME Map for all servers
  }
  login(user) {
    const sessionId = `s${this.store.size + 1}-${user}`;
    this.store.set(sessionId, user);
    return sessionId;
  }
  whoami(cookie) {
    return this.store.get(cookie) ?? null;
  }
}

// 3. Production-shaped: no store at all. The cookie carries the user and an expiry time,
//    plus a signature that only servers holding SECRET can make (an HMAC).
const SECRET = 'demo-only-load-a-real-secret-from-your-secret-store';
const signature = (payload) => createHmac('sha256', SECRET).update(payload).digest('hex');

class SignedCookieServer {
  constructor(name, ttlS = 3600) {
    this.name = name;
    this.ttlS = ttlS;
  }
  login(user, now = Date.now() / 1000) {
    const payload = `${user}|${Math.floor(now + this.ttlS)}`;
    return `${payload}|${signature(payload)}`;
  }
  whoami(cookie, now = Date.now() / 1000) {
    const parts = cookie.split('|');
    if (parts.length < 3) return null;
    const sig = parts.pop();
    const expires = parts.pop();
    const user = parts.join('|');
    const expected = Buffer.from(signature(`${user}|${expires}`));
    const given = Buffer.from(sig);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null; // changed
    if (Number(expires) < now) return null; // expired
    return user;
  }
}

function sixClicks(servers) {
  // Click 1 logs in; clicks 2-6 ask "who am I?". The balancer takes turns.
  let turn = 0;
  const next = () => servers[turn++ % servers.length];
  const first = next();
  const cookie = first.login('asha');
  const rows = [`click 1 -> ${first.name}: logged in`];
  for (let click = 2; click <= 6; click++) {
    const server = next();
    const user = server.whoami(cookie);
    rows.push(`click ${click} -> ${server.name}: ${user ? `hello ${user}` : 'LOGIN PAGE'}`);
  }
  return rows;
}

const names = ['server-1', 'server-2', 'server-3'];
const store = new Map();
for (const [title, servers] of [
  ["sessions in each server's memory", names.map((n) => new MemoryServer(n))],
  ['sessions in a shared store', names.map((n) => new SharedStoreServer(n, store))],
  ['signed cookie, no store', names.map((n) => new SignedCookieServer(n))],
]) {
  const rows = sixClicks(servers);
  const bounced = rows.filter((r) => r.includes('LOGIN PAGE')).length;
  console.log(`${title}: ${bounced} of 6 clicks bounced to the login page`);
  for (const r of rows) console.log('   ', r);
}

const s = new SignedCookieServer('server-1');
const cookie = s.login('asha', 1_000_000);
const forged = cookie.replace('asha', 'admin');
console.log('signed cookie checks:');
console.log('    genuine, in time  ->', s.whoami(cookie, 1_000_100));
console.log('    user changed      ->', s.whoami(forged, 1_000_100));
console.log('    after expiry      ->', s.whoami(cookie, 1_000_000 + 3601));
