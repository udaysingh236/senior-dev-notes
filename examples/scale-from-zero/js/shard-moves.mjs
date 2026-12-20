// How many users must move to another machine when a sharded database grows from 4 to 5 machines.
// Run: node shard-moves.mjs
const USERS = 1_000_000; // user ids 1..1,000,000
const LOGICAL_SHARDS = 480;

// Naive: pick the machine straight from the id.
const machineByModulo = (userId, machines) => userId % machines;

// Better: id -> one of 480 fixed logical shards -> a table maps each shard to a machine.
// The id-to-shard rule never changes; growing the fleet only edits the table.
const tableFor4 = () => Array.from({ length: LOGICAL_SHARDS }, (_, shard) => Math.floor(shard / 120));
function tableFor5() {
  // Each of the 4 old machines hands its last 24 shards to the new machine 4.
  const table = tableFor4();
  for (let old = 0; old < 4; old++) {
    for (let shard = old * 120 + 96; shard < old * 120 + 120; shard++) table[shard] = 4;
  }
  return table;
}
const TABLES = { 4: tableFor4(), 5: tableFor5() };
const machineByLogicalShard = (userId, machines) => TABLES[machines][userId % LOGICAL_SHARDS];

function moved(route) {
  let count = 0;
  for (let u = 1; u <= USERS; u++) if (route(u, 4) !== route(u, 5)) count++;
  return `${Math.round((count / USERS) * 100)}%`;
}

console.log(`user 1,234,567: modulo 4 -> machine ${machineByModulo(1_234_567, 4)}, modulo 5 -> machine ${machineByModulo(1_234_567, 5)}; logical shard ${1_234_567 % LOGICAL_SHARDS}`);
console.log(`modulo by machine count: ${moved(machineByModulo)} of users move`);
console.log(`480 logical shards     : ${moved(machineByLogicalShard)} of users move`);
