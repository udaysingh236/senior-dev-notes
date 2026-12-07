"""Decode a real urllib3 Retry setting: which waits does it produce, and what does it retry?

requests hands this object to urllib3, so it is the retry policy much Python code already runs.
Needs urllib3 2.x (it comes with requests; otherwise pip install urllib3).

Run: python3 urllib3_retry.py
"""

from urllib3.exceptions import ReadTimeoutError
from urllib3.util.retry import Retry

# The setting decoded on the page, as you would pass it to requests:
#   session.mount("https://", HTTPAdapter(max_retries=retry))
retry = Retry(
    total=3,                           # at most 3 retries, so up to 4 attempts
    backoff_factor=0.1,                # the waits grow from 0.1 s, doubling
    backoff_jitter=0.0,                # no randomness (the default)
    status_forcelist=[502, 503, 504],  # retry these status codes
    allowed_methods=["GET"],           # retry only GET requests
)

# Pretend every attempt times out and ask urllib3 how long it would sleep before each retry.
timeout = ReadTimeoutError(None, "/stock/42", "timed out")
r = retry
for n in range(1, 4):
    r = r.increment(method="GET", url="/stock/42", error=timeout)
    print(f"before retry {n}: sleep {r.get_backoff_time():.1f} s")

try:
    r.increment(method="GET", url="/stock/42", error=timeout)
except Exception as err:  # MaxRetryError: the fourth failure ends the request
    print("after attempt 4 fails:", type(err).__name__)

print("retry a 503 on GET? ", retry.is_retry("GET", 503))
print("retry a 503 on POST?", retry.is_retry("POST", 503))
print("retry a 404 on GET? ", retry.is_retry("GET", 404))
