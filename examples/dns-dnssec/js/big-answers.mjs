// Small answers travel over UDP; an answer too big for UDP comes back cut short (TC=1) and the
// client asks again over TCP.
//
// Reuses the DNS message code and the toy authoritative server from examples/dns/js.
// Run: node big-answers.mjs   (about 1 second, works offline)
import * as w from '../../dns/js/dnswire.mjs';
import { ToyServer, Zone } from '../../dns/js/toy-server.mjs';

const SERVER = ['127.0.0.1', 8053];

/** UDP first; if the answer comes back truncated, the same question again over TCP. */
async function ask(name, type) {
  const { query } = w.buildQuery(name, type, { edns: 1232 }); // "I accept UDP answers up to 1,232 bytes"
  const reply = w.parseMessage(await w.askUdp(...SERVER, query));
  if (!reply.tc) return [reply, 'UDP'];
  console.log(`  UDP reply: ${reply.size} bytes, TC=1, ${reply.answer.length} records (header and question only)`);
  return [w.parseMessage(await w.askTcp(...SERVER, query)), 'TCP'];
}

const server = await ToyServer.start(new Zone(), SERVER[1]);
for (const [name, type] of [['api.shop.example.test.', 'A'], ['big.shop.example.test.', 'TXT']]) {
  console.log(`${type} ${name}`);
  const [reply, transport] = await ask(name, type);
  console.log(`  ${transport} answer: ${reply.size} bytes, ${reply.answer.length} records`);
}
server.close();
