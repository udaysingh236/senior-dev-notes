"""How much space embeddings take, and what shrinking each number does to similarity.

int8: each number becomes a whole number from -127 to 127 (1 byte instead of 4).
binary: each number keeps only its sign, 1 bit (32 times smaller than 4 bytes).
"""
import math
from contrastive import mulberry32
from similarity import cosine

DIMS = 384


def storage(count: int, dims: int) -> None:
    sizes = {"float32": count * dims * 4, "int8": count * dims, "binary": count * dims // 8}
    for name, size in sizes.items():
        print(f"  {name:<8} {size:>15,} bytes = {size / 1e9:.3f} GB")


def to_int8(v: list[float], scale: float) -> list[int]:
    return [max(-127, min(127, round(x / scale * 127))) for x in v]


def to_bits(v: list[float]) -> list[int]:
    return [1 if x > 0 else 0 for x in v]


def bit_similarity(a: list[int], b: list[int]) -> float:
    """Share of positions where the signs agree (1 - Hamming distance / length)."""
    return sum(x == y for x, y in zip(a, b)) / len(a)


if __name__ == "__main__":
    print("1,000,000 chunks x 1,536 numbers:")
    storage(1_000_000, 1536)

    rand = mulberry32(42)
    query = [rand() * 2 - 1 for _ in range(DIMS)]
    # Four documents: the query plus more and more random noise, so each is less similar.
    docs = {f"doc {k}": [q + noise * (rand() * 2 - 1) for q in query]
            for k, noise in enumerate([0.5, 1.0, 2.0, 4.0], start=1)}
    scale = max(abs(x) for v in [query, *docs.values()] for x in v)
    qi, qb = to_int8(query, scale), to_bits(query)
    print(f"\nOne query against four documents, {DIMS} numbers each:")
    print("           float32   int8   binary (signs that agree)")
    for name, d in docs.items():
        print(f"  {name}    {cosine(query, d):.3f}   {cosine(qi, to_int8(d, scale)):.3f}   "
              f"{bit_similarity(qb, to_bits(d)):.3f}")
