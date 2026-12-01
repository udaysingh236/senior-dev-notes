// Check a DS record the way a validating resolver does: hash the child's key and compare the
// result with the hash the parent published.
//
// The key is the real root zone key KSK-2024 (key tag 38696), which has signed the root's key set
// since 11 October 2026. Its public key and DS digest are copied from IANA's trust anchor file,
// https://data.iana.org/root-anchors/root-anchors.xml (read 1 December 2026).
// The digest rule is RFC 4034, section 5.1.4: SHA-256 over the owner name and the DNSKEY data.
//
// Run: node check-ds.mjs   (standard library only, works offline)
import { createHash } from 'node:crypto';

const [FLAGS, PROTOCOL, ALGORITHM] = [257, 3, 8]; // 257 = a key-signing key; protocol is always 3; 8 = RSA/SHA-256
const PUBLIC_KEY = Buffer.from(
  'AwEAAa96jeuknZlaeSrvyAJj6ZHv28hhOKkx3rLGXVaC6rXTsDc449/cidltpkyGwCJNnOAlFNKF2jBosZBU5eeHspaQ' +
    'WOmOElZsjICMQMC3aeHbGiShvZsx4wMYSjH8e7Vrhbu6irwCzVBApESjbUdpWWmEnhathWu1jo+siFUiRAAxm9qyJNg/' +
    'wOZqqzL/dL/q8PkcRU5oUKEpUge71M3ej2/7CPqpdVwuMoTvoB+ZOT4YeGyxMvHmbrxlFzGOHOijtzN+u1TQNatX2XBu' +
    'zZNQ1K+s2CXkPIZo7s6JgZyvaBevYtxPvYLw4z9mR7K2vaF18UYH9Z9GNUUeayffKC73PYc=',
  'base64',
);
const PUBLISHED_DS = '683D2D0ACB8C9B712A1948B27F741219298D0A450D612C483AF444A4C0FB2B16';

/** The DNSKEY record's data as it travels: flags (2 bytes), protocol (1), algorithm (1), key. */
function dnskeyData(publicKey) {
  const head = Buffer.alloc(4);
  head.writeUInt16BE(FLAGS, 0);
  head[2] = PROTOCOL;
  head[3] = ALGORITHM;
  return Buffer.concat([head, publicKey]);
}

/** What the parent publishes in the DS record: SHA-256 of the owner name plus the key data. */
function dsDigest(ownerWire, publicKey) {
  return createHash('sha256').update(Buffer.concat([ownerWire, dnskeyData(publicKey)])).digest('hex').toUpperCase();
}

/** The short number that names a key in RRSIG and DS records (RFC 4034, appendix B). */
function keyTag(data) {
  let total = 0;
  data.forEach((b, i) => { total += i % 2 ? b : b << 8; });
  return (total + (total >>> 16)) & 0xffff;
}

const root = Buffer.from([0]); // the root's name on the wire: one empty label
console.log(`key: ${PUBLIC_KEY.length} bytes, key tag ${keyTag(dnskeyData(PUBLIC_KEY))}`);
console.log(`published DS : ${PUBLISHED_DS}`);
const ours = dsDigest(root, PUBLIC_KEY);
console.log(`computed     : ${ours}  -> ${ours === PUBLISHED_DS ? 'match: key trusted' : 'MISMATCH'}`);

const forged = Buffer.from(PUBLIC_KEY);
forged[100] ^= 0x01; // an attacker's key: change one bit of one byte
const theirs = dsDigest(root, forged);
console.log(`one bit off  : ${theirs}  -> ${theirs === PUBLISHED_DS ? 'match' : 'MISMATCH: key rejected'}`);
