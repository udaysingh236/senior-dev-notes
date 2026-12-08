"""Same 75 training emails, same one neuron, three learning rates side by side.

Run: python3 learning_rates.py
"""
import json
import math
from pathlib import Path

DATA = json.loads((Path(__file__).parent.parent / "emails.json").read_text())
EPOCHS_TO_SHOW = (1, 2, 3, 10, 100, 2000)


def sigmoid(z: float) -> float:
    return 1 / (1 + math.exp(-z)) if z >= 0 else math.exp(z) / (1 + math.exp(z))  # no overflow


def train(learning_rate: float) -> dict[int, float]:
    w, b, shown = [0.0, 0.0, 0.0], 0.0, {}
    n = len(DATA["train"])
    for epoch in range(1, 2001):
        grad_w, grad_b, loss = [0.0, 0.0, 0.0], 0.0, 0.0
        for *x, y in DATA["train"]:
            p = sigmoid(sum(wi * xi for wi, xi in zip(w, x)) + b)
            p = min(max(p, 1e-12), 1 - 1e-12)       # guard the logarithm
            loss += -math.log(p if y else 1 - p)
            for i in range(3):
                grad_w[i] += (p - y) * x[i]
            grad_b += p - y
        w = [wi - learning_rate * g / n for wi, g in zip(w, grad_w)]
        b -= learning_rate * grad_b / n
        if epoch in EPOCHS_TO_SHOW:
            shown[epoch] = loss / n
    return shown


rates = (0.005, 0.05, 1.0)
runs = {lr: train(lr) for lr in rates}
print("epoch  " + "".join(f"lr {lr:<8}" for lr in rates))
for epoch in EPOCHS_TO_SHOW:
    print(f"{epoch:5}  " + "".join(f"{runs[lr][epoch]:<11.3f}" for lr in rates))
