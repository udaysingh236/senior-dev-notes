"""The recipe app's numbers at every stop on the page, worked by code so the page can be checked.

Run: python3 capacity.py
"""
import math

REQUESTS_PER_USER_PER_DAY = 20
PEAK_FACTOR = 3
APP_MS, DB_MS = 20, 4          # processor time per request
PLAN = 0.70                     # keep each part at most 70% busy at the peak
READ_SHARE, WRITE_SHARE = 0.9, 0.1


def peak_rps(users: int) -> float:
    per_day = users * REQUESTS_PER_USER_PER_DAY
    return per_day / 86_400 * PEAK_FACTOR


def planned(cores: int, ms: float) -> float:
    """Requests a second a machine should take: cores x (1000 / ms) x 70%."""
    return cores * (1000 / ms) * PLAN


print(f"{'users':>12} {'peak req/s':>11} {'app servers (4-core)':>21} {'db load':>9}")
for users in [10_000, 300_000, 1_000_000, 3_000_000, 40_000_000]:
    peak = peak_rps(users)
    servers = math.ceil(peak / planned(4, APP_MS))
    print(f"{users:>12,} {peak:>11,.0f} {servers:>21} {peak / planned(4, DB_MS):>8.0%}")

print("\nstop 1, app and database on one 4-core machine:",
      f"{planned(4, APP_MS + DB_MS):.0f} req/s planned")

peak = 2_100
reads, writes = peak * READ_SHARE, peak * WRITE_SHARE
for hit in (0.80, 0.90, 0.95):
    misses = reads * (1 - hit)
    print(f"stop 4, cache answers {hit:.0%}: {misses:.0f} reads + {writes:.0f} writes",
          f"= {misses + writes:.0f} req/s on the database")

# Uptime: copies side by side multiply the chances of being down; a chain multiplies the
# chances of being up.
HOURS = 365 * 24
one = 0.995
pair = 1 - (1 - one) ** 2
print(f"\none server down {(1 - one) * HOURS:.0f} h/yr; a pair down {(1 - pair) * HOURS * 60:.0f} min/yr")
chain = 0.999 * pair * one
print(f"chain LB x app pair x one DB = {chain:.4%}, down {(1 - chain) * HOURS:.0f} h/yr")
chain2 = 0.999 * pair * pair
print(f"chain LB x app pair x DB pair = {chain2:.4%}, down {(1 - chain2) * HOURS:.0f} h/yr")
