"""Decode the gRPC service config shown on the page, using the rules of gRFC A6.

It does not need gRPC: it reads the JSON and prints what a gRPC client would do with it.
Run: python3 grpc_config.py
"""

import json
from pathlib import Path

config = json.loads((Path(__file__).parent.parent / "grpc-service-config.json").read_text())
policy = config["methodConfig"][0]["retryPolicy"]
throttle = config["retryThrottling"]

attempts = min(policy["maxAttempts"], 5)  # values above 5 are treated as 5
base = float(policy["initialBackoff"].rstrip("s"))
cap = float(policy["maxBackoff"].rstrip("s"))
mult = policy["backoffMultiplier"]

print(f"attempts: {attempts} (1 first try + {attempts - 1} retries)")
for n in range(1, attempts):
    d = min(base * mult ** (n - 1), cap)  # capped exponential wait
    print(f"before retry {n}: {d * 0.8:.2f} to {d * 1.2:.2f} s (±20% around {d:.1f} s)")
print("retried status codes:", ", ".join(policy["retryableStatusCodes"]))

# Throttling: failure -1, success +tokenRatio; retries stop at or below maxTokens / 2.
ratio = throttle["tokenRatio"]
print(f"retries stop when the count falls to {throttle['maxTokens'] / 2:g}")
print(f"the count holds steady at a failure rate of {ratio / (1 + ratio):.1%}")
