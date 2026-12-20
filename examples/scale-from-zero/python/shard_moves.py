"""How many users must move to another machine when a sharded database grows from 4 to 5 machines.

Run: python3 shard_moves.py
"""
USERS = range(1, 1_000_001)  # user ids 1..1,000,000
LOGICAL_SHARDS = 480


def machine_by_modulo(user_id: int, machines: int) -> int:
    # Naive: pick the machine straight from the id.
    return user_id % machines


# Better: id -> one of 480 fixed logical shards -> a table maps each shard to a machine.
# The id-to-shard rule never changes; growing the fleet only edits the table.
def table_for_4() -> dict[int, int]:
    return {shard: shard // 120 for shard in range(LOGICAL_SHARDS)}  # 120 shards per machine


def table_for_5() -> dict[int, int]:
    # Each of the 4 old machines hands its last 24 shards to the new machine 4,
    # so every machine ends with 96. Nothing else moves.
    table = table_for_4()
    for old in range(4):
        for shard in range(old * 120 + 96, old * 120 + 120):
            table[shard] = 4
    return table


TABLES = {4: table_for_4(), 5: table_for_5()}


def machine_by_logical_shard(user_id: int, machines: int) -> int:
    return TABLES[machines][user_id % LOGICAL_SHARDS]


def moved(route) -> float:
    return sum(route(u, 4) != route(u, 5) for u in USERS) / len(USERS)


print(f"user 1,234,567: modulo 4 -> machine {machine_by_modulo(1_234_567, 4)},",
      f"modulo 5 -> machine {machine_by_modulo(1_234_567, 5)};",
      f"logical shard {1_234_567 % LOGICAL_SHARDS}")
print(f"modulo by machine count: {moved(machine_by_modulo):.0%} of users move")
print(f"480 logical shards     : {moved(machine_by_logical_shard):.0%} of users move")
