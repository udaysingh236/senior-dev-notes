// How much space embeddings take, and what shrinking each number does to similarity.
// int8: each number becomes a whole number from -127 to 127 (1 byte instead of 4).
// binary: each number keeps only its sign, 1 bit (32 times smaller than 4 bytes).
import { mulberry32 } from './contrastive.mjs';
import { cosine } from './similarity.mjs';

const DIMS = 384;

function storage(count, dims) {
  const sizes = { float32: count * dims * 4, int8: count * dims, binary: (count * dims) / 8 };
  for (const [name, size] of Object.entries(sizes)) {
    console.log(`  ${name.padEnd(8)} ${size.toLocaleString('en-US').padStart(15)} bytes = ${(size / 1e9).toFixed(3)} GB`);
  }
}

const toInt8 = (v, scale) => v.map((x) => Math.max(-127, Math.min(127, Math.round((x / scale) * 127))));
const toBits = (v) => v.map((x) => (x > 0 ? 1 : 0));

/** Share of positions where the signs agree (1 - Hamming distance / length). */
const bitSimilarity = (a, b) => a.filter((x, i) => x === b[i]).length / a.length;

console.log('1,000,000 chunks x 1,536 numbers:');
storage(1_000_000, 1536);

const rand = mulberry32(42);
const query = Array.from({ length: DIMS }, () => rand() * 2 - 1);
// Four documents: the query plus more and more random noise, so each is less similar.
const docs = [0.5, 1, 2, 4].map((noise) => query.map((q) => q + noise * (rand() * 2 - 1)));
const scale = Math.max(...[query, ...docs].flat().map(Math.abs));
const qi = toInt8(query, scale);
const qb = toBits(query);
console.log(`\nOne query against four documents, ${DIMS} numbers each:`);
console.log('           float32   int8   binary (signs that agree)');
docs.forEach((d, k) => {
  console.log(`  doc ${k + 1}    ${cosine(query, d).toFixed(3)}   ${cosine(qi, toInt8(d, scale)).toFixed(3)}   ` +
    `${bitSimilarity(qb, toBits(d)).toFixed(3)}`);
});
