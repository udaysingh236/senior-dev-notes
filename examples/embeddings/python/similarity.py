"""Compare five support messages: by shared words (naive), then by embedding similarity.

The three numbers per message are hand-picked for teaching (how much the message is about
money, delivery and account access). A real model outputs hundreds of unnamed numbers.
"""
import math

MESSAGES = {
    "refund my order": [0.9, 0.3, 0.1],
    "where is my parcel": [0.1, 0.9, 0.1],
    "my package has not arrived": [0.2, 0.8, 0.1],
    "reset my password": [0.1, 0.1, 0.9],
}
QUERY = ("I want my money back", [0.8, 0.1, 0.2])


def shared_words(a: str, b: str) -> set[str]:
    """The naive way: which words do the two messages have in common?"""
    return set(a.lower().split()) & set(b.lower().split())


def dot(a: list[float], b: list[float]) -> float:
    return sum(x * y for x, y in zip(a, b))


def length(a: list[float]) -> float:
    return math.sqrt(dot(a, a))


def cosine(a: list[float], b: list[float]) -> float:
    """How closely two arrows point the same way: 1 = same direction, 0 = at right angles."""
    return dot(a, b) / (length(a) * length(b))


def normalize(a: list[float]) -> list[float]:
    """Scale the arrow to length 1, keeping its direction."""
    n = length(a)
    return [x / n for x in a]


def distance(a: list[float], b: list[float]) -> float:
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(a, b)))


if __name__ == "__main__":
    text, q = QUERY
    print(f'Query: "{text}"\n')
    print("Naive: shared words")
    for msg in MESSAGES:
        print(f"  {msg:<28} {sorted(shared_words(text, msg))}")

    print("\nEmbeddings: cosine similarity, highest first")
    for msg, v in sorted(MESSAGES.items(), key=lambda kv: -cosine(q, kv[1])):
        print(f"  {msg:<28} {cosine(q, v):.3f}")

    print("\nAfter normalizing to length 1: dot product equals cosine, distance gives the same order")
    qn = normalize(q)
    for msg, v in MESSAGES.items():
        vn = normalize(v)
        print(f"  {msg:<28} dot {dot(qn, vn):.3f}  distance {distance(qn, vn):.3f}")
