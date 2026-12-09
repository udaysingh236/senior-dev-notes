"""The same 3 -> 8 -> 1 spam network, written with PyTorch, the way most real training code looks.

The page decodes these lines one by one. Needs PyTorch: pip install -r requirements.txt
Run: python3 pytorch_network.py
"""
import json
from pathlib import Path

import torch
from torch import nn

DATA = json.loads((Path(__file__).parent.parent / "emails.json").read_text())
SCALE = torch.tensor([10.0, 6.0, 1.0])            # same input scaling as tiny_network.py


def tensors(rows):
    t = torch.tensor(rows, dtype=torch.float32)
    return t[:, :3] / SCALE, t[:, 3:]              # inputs, right answers


x_train, y_train = tensors(DATA["train"])
x_val, y_val = tensors(DATA["validation"])

torch.manual_seed(0)
model = nn.Sequential(nn.Linear(3, 8), nn.ReLU(), nn.Linear(8, 1))
loss_fn = nn.BCEWithLogitsLoss()                   # sigmoid + log loss in one step
optimizer = torch.optim.SGD(model.parameters(), lr=0.2)
batch_size = 5

for epoch in range(1, 1001):
    for start in range(0, len(x_train), batch_size):
        xb, yb = x_train[start:start + batch_size], y_train[start:start + batch_size]
        loss = loss_fn(model(xb), yb)              # forward pass and loss
        optimizer.zero_grad()                      # clear the last batch's gradients
        loss.backward()                            # backpropagation
        optimizer.step()                           # gradient descent step
    if epoch in (1, 100, 1000):
        with torch.no_grad():                      # inference: no graph, no gradients
            val = loss_fn(model(x_val), y_val).item()
        print(f"epoch {epoch:4}: training batch loss {loss.item():.3f}, validation loss {val:.3f}")

with torch.no_grad():
    for name, x, y in (("training", x_train, y_train), ("validation", x_val, y_val)):
        right = ((torch.sigmoid(model(x)) >= 0.5).float() == y).float().mean().item()
        print(f"right on {right:.0%} of {name} emails")
print(f"parameters: {sum(p.numel() for p in model.parameters())}")
