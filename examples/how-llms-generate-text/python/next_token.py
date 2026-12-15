"""From scores to one token: softmax, temperature, greedy and sampling."""
import math
from toy_model import mulberry32

LOGITS = {" Paris": 5.0, " Lyon": 3.0, " a": 2.0, " known": 1.0}  # after "The capital of France is"


def softmax(logits: dict[str, float], temperature: float = 1.0) -> dict[str, float]:
    """Turn scores into probabilities that add up to 1."""
    scaled = {tok: s / temperature for tok, s in logits.items()}
    top = max(scaled.values())  # subtract the largest first so exp() never overflows
    powers = {tok: math.exp(s - top) for tok, s in scaled.items()}
    total = sum(powers.values())
    return {tok: p / total for tok, p in powers.items()}


def greedy(probs: dict[str, float]) -> str:
    return max(probs, key=probs.get)


def sample(probs: dict[str, float], rand: float) -> str:
    """Weighted pick: walk the tokens, adding up chances, until we pass the random number."""
    running = 0.0
    for tok, p in probs.items():
        running += p
        if rand < running:
            return tok
    return tok  # guards against rounding: the total can be 0.9999999


if __name__ == "__main__":
    for t in (0.5, 1.0, 2.0):
        probs = softmax(LOGITS, t)
        print(f"temperature {t}: " + ", ".join(f"{tok.strip()} {p:.1%}" for tok, p in probs.items()))

    probs = softmax(LOGITS)
    print("greedy picks:", greedy(probs).strip())
    rand = mulberry32(42)
    counts = {tok: 0 for tok in probs}
    for _ in range(1000):
        counts[sample(probs, rand())] += 1
    print("1,000 samples:", ", ".join(f"{tok.strip()} {n}" for tok, n in counts.items()))
