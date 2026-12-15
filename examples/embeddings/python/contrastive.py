"""Train a tiny embedding model with contrastive learning, with and without negatives.

The model: every word gets a 2-number vector (a word-embedding table, like an LLM's token table).
A sentence's vector is the average of its word vectors (mean pooling), and we compare sentences
by the angle between their vectors (cosine similarity). Training sees 4 pairs of sentences that
mean the same thing. With negatives, each sentence is pulled toward its partner and pushed away
from the 6 others in the batch. Without negatives, it is only pulled.
"""
import math

PAIRS = [
    ("refund my order", "i want my money back"),
    ("where is my parcel", "my package has not arrived"),
    ("reset my password", "i forgot my login"),
    ("when do you open", "what are your hours"),
]
TEXTS = [t for pair in PAIRS for t in pair]          # 8 sentences; partners are 0-1, 2-3, ...
VOCAB = sorted({w for t in TEXTS for w in t.split()})
TEMPERATURE = 0.2                                    # divides scores before softmax


def mulberry32(seed: int):
    """A small seeded random generator, identical in the JavaScript version."""
    state = seed & 0xFFFFFFFF

    def next_float() -> float:
        nonlocal state
        state = (state + 0x6D2B79F5) & 0xFFFFFFFF
        t = state
        t = ((t ^ (t >> 15)) * (t | 1)) & 0xFFFFFFFF
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296

    return next_float


def init_table(seed: int) -> dict[str, list[float]]:
    rand = mulberry32(seed)
    return {w: [rand() * 2 - 1, rand() * 2 - 1] for w in VOCAB}


def embed(table: dict[str, list[float]], text: str) -> list[float]:
    """Mean pooling: average the word vectors."""
    words = text.split()
    return [sum(table[w][d] for w in words) / len(words) for d in range(2)]


def angle(v: list[float]) -> float:
    return math.atan2(v[1], v[0])


def similarity(table, a: str, b: str) -> float:
    """Cosine similarity of two 2-number vectors is the cosine of the angle between them."""
    return math.cos(angle(embed(table, a)) - angle(embed(table, b)))


def row_loss(scores: dict[int, float], partner: int) -> tuple[float, dict[int, float]]:
    """scores: cosine similarity of one sentence with every other sentence in the batch.
    Returns the loss and, for each score, which way and how hard training should push it."""
    scaled = {j: s / TEMPERATURE for j, s in scores.items()}
    top = max(scaled.values())                 # subtract the largest so exp() never overflows
    exps = {j: math.exp(s - top) for j, s in scaled.items()}
    total = sum(exps.values())
    share = {j: e / total for j, e in exps.items()}
    loss = -math.log(share[partner])           # near 0 when the partner takes all the share
    # Positive push = lower this score; negative = raise it. The partner's is always negative.
    push = {j: (share[j] - (1.0 if j == partner else 0.0)) / TEMPERATURE for j in scores}
    return loss, push


def train_step(table, lr: float, use_negatives: bool) -> float:
    """One step of gradient descent on the whole batch. Returns the average loss."""
    vecs = [embed(table, t) for t in TEXTS]
    th = [angle(v) for v in vecs]
    n = len(TEXTS)
    grad_th = [0.0] * n                              # how the loss changes with each angle
    total = 0.0
    for i in range(n):
        p = i ^ 1                                     # the partner's index: 0<->1, 2<->3, ...
        if use_negatives:
            scores = {j: math.cos(th[i] - th[j]) for j in range(n) if j != i}
            loss, push = row_loss(scores, p)
        else:
            loss, push = 1 - math.cos(th[i] - th[p]), {p: -1.0}   # only pull partners together
        total += loss
        for j, d_score in push.items():
            s = math.sin(th[i] - th[j])              # d cos(a - b)/da = -sin(a - b)
            grad_th[i] += d_score * -s
            grad_th[j] += d_score * s
    # Push each angle's gradient back through atan2 and the average to the word vectors.
    grads = {w: [0.0, 0.0] for w in VOCAB}
    for i, t in enumerate(TEXTS):
        a, b = vecs[i]
        r2 = a * a + b * b
        words = t.split()
        for w in words:
            grads[w][0] += grad_th[i] * (-b / r2) / len(words)
            grads[w][1] += grad_th[i] * (a / r2) / len(words)
    for w in VOCAB:
        table[w][0] -= lr * grads[w][0]
        table[w][1] -= lr * grads[w][1]
    return total / n


def report(table, label: str) -> None:
    pair_sims = [similarity(table, a, b) for a, b in PAIRS]
    other = [similarity(table, TEXTS[i], TEXTS[j])
             for i in range(len(TEXTS)) for j in range(i + 1, len(TEXTS)) if j != (i ^ 1)]
    print(f"{label}: partners {sum(pair_sims) / len(pair_sims):.2f}, "
          f"unrelated {sum(other) / len(other):.2f}")


if __name__ == "__main__":
    for use_negatives in (True, False):
        table = init_table(seed=7)
        name = "with negatives" if use_negatives else "without negatives"
        report(table, f"{name:<18} before training")
        for _ in range(300):
            train_step(table, lr=0.05, use_negatives=use_negatives)
        report(table, f"{name:<18} after 300 steps ")
        q = "i want my refund"  # a sentence the model never saw
        best = max(TEXTS, key=lambda t: similarity(table, q, t))
        print(f'{"":<18} new query "{q}": closest "{best}" ({similarity(table, q, best):.2f}), '
              f'"reset my password" {similarity(table, q, "reset my password"):.2f}\n')
