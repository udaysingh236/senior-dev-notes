"""SLIs, SLOs and error budgets on one month of a checkout service, minute by minute.

The month: 30 days, 25 checkout requests a minute (1,080,000 requests), a target (SLO) of 99.9%.
Four things go wrong:
  day 4:      a 5-minute blip, 5% of requests fail
  day 11:     a 20-minute outage, every request fails
  days 19-21: a slow leak, 0.3% of requests fail for 3 days
  always:     0.02% of requests fail in the background

The script prints:
  1. the error budget, and how much each problem spent
  2. the budget left at the end of chosen days (the page's state tables)
  3. what happens if the leak lasts 4 days instead of 3
  4. when each alert design starts firing, and when it stops after the problem ends
  5. the outage minute by minute: the 5-minute and 1-hour burn rates

Run: python3 slo_demo.py   (standard library only)
"""
from dataclasses import dataclass

DAY = 24 * 60                    # minutes in a day
MINUTES = 30 * DAY               # 43,200 minutes in 30 days
PER_MINUTE = 25                  # requests a minute
SLO = 0.999                      # 99.9% of requests must be good
BACKGROUND = 0.0002              # 0.02% of requests fail on a normal day


@dataclass
class Incident:
    name: str
    start: int      # minute of the month (minute 0 is the first minute of day 1)
    minutes: int
    error_rate: float


BLIP = Incident("5-minute blip, 5% errors", 3 * DAY + 600, 5, 0.05)
OUTAGE = Incident("20-minute outage, 100% errors", 10 * DAY + 840, 20, 1.0)
LEAK = Incident("3-day slow leak, 0.3% errors", 18 * DAY, 3 * DAY, 0.003)
INCIDENTS = [BLIP, OUTAGE, LEAK]


def bad_requests_per_minute(incidents: list[Incident]) -> list[float]:
    """Expected failed requests in each minute of the month."""
    bad = [PER_MINUTE * BACKGROUND] * MINUTES
    for inc in incidents:
        for m in range(inc.start, inc.start + inc.minutes):
            bad[m] = PER_MINUTE * inc.error_rate
    return bad


def running_total(bad: list[float]) -> list[float]:
    """prefix[m] = failed requests in minutes 0 .. m-1, so any window is one subtraction."""
    prefix = [0.0]
    for b in bad:
        prefix.append(prefix[-1] + b)
    return prefix


def burn_rate(prefix: list[float], end: int, window: int) -> float:
    """Error rate over the last `window` minutes, divided by the allowed error rate (1 - SLO)."""
    start = max(0, end - window)
    errors = prefix[end] - prefix[start]
    requests = (end - start) * PER_MINUTE
    return (errors / requests) / (1 - SLO)


# Burn-rate alerts: (name, burn rate, long window, short window), windows in minutes.
ALERTS = [
    ("page: 14.4x over 1 h and 5 min", 14.4, 60, 5),
    ("page: 6x over 6 h and 30 min", 6.0, 360, 30),
    ("ticket: 1x over 3 days and 6 h", 1.0, 3 * DAY, 360),
]


def main() -> None:
    bad = bad_requests_per_minute(INCIDENTS)
    prefix = running_total(bad)
    total = MINUTES * PER_MINUTE
    budget = total * (1 - SLO)                       # failed requests we may have this month

    print(f"1. Requests this month: {total:,}. SLO {SLO:.1%}: error budget = {budget:,.0f} failed requests")
    print(f"  as time: {MINUTES:,} minutes x {1 - SLO:.1%} = {MINUTES * (1 - SLO):.1f} minutes of full outage")
    quiet_minutes = MINUTES - sum(inc.minutes for inc in INCIDENTS)   # minutes with no incident
    spent_background = quiet_minutes * PER_MINUTE * BACKGROUND
    print(f"  background 0.02%: {spent_background:6.0f} failed ({spent_background / budget:4.0%} of budget)")
    for inc in INCIDENTS:
        spent = inc.minutes * PER_MINUTE * inc.error_rate
        print(f"  {inc.name:31}: {spent:6.0f} failed ({spent / budget:4.0%} of budget)")
    used = prefix[-1]
    print(f"  month total: {used:,.0f} failed, SLI = {1 - used / total:.4%}, budget left = {1 - used / budget:.0%}")

    print("2. Budget left at the end of each day")
    for day in [1, 2, 3, 4, 10, 11, 18, 19, 20, 21, 30]:
        spent = prefix[day * DAY]
        print(f"  day {day:2}: spent {spent:7.1f}, left {budget - spent:7.1f} ({(budget - spent) / budget:6.1%})")

    long_leak = Incident("4-day slow leak", LEAK.start, 4 * DAY, LEAK.error_rate)
    used4 = sum(bad_requests_per_minute([BLIP, OUTAGE, long_leak]))
    print(f"3. If the leak lasts 4 days: {used4:,.1f} failed, SLI = {1 - used4 / total:.4%}, "
          f"budget left = {budget - used4:,.1f} ({(budget - used4) / budget:.1%})")

    def one_window(rate: float, window: int):
        return lambda m: burn_rate(prefix, m, window) >= rate

    def two_windows(rate: float, long_w: int, short_w: int):
        return lambda m: burn_rate(prefix, m, long_w) >= rate and burn_rate(prefix, m, short_w) >= rate

    designs = [("naive: errors > 1% over 5 min", lambda m: burn_rate(prefix, m, 5) * (1 - SLO) > 0.01),
               ("one window: 14.4x over 1 h", one_window(14.4, 60))]
    designs += [(name, two_windows(rate, lw, sw)) for name, rate, lw, sw in ALERTS]

    print("4. When does each alert start, and when does it stop after the problem ends?")
    for inc in INCIDENTS:
        print(f"  {inc.name}")
        end = inc.start + inc.minutes
        for name, check in designs:
            fired = next((m for m in range(inc.start + 1, end + 360 + 1) if check(m)), None)
            if fired is None:
                print(f"    {name:31}  never fires")
                continue
            stop = next(m for m in range(max(fired, end), MINUTES + 1) if not check(m))
            print(f"    {name:31}  fires after {fired - inc.start:4} min, stops {stop - end:4} min after the end")

    print("5. The outage minute by minute (minutes since it started; it ends at 20)")
    print("   minute  bad in last 5 min  burn 5 min  bad in last hour  burn 1 h")
    for t in [1, 5, 10, 20, 21, 25, 26, 40, 60, 79, 80]:
        m = OUTAGE.start + t
        print(f"   {t:6}  {prefix[m] - prefix[m - 5]:17.1f}  {burn_rate(prefix, m, 5):10.1f}"
              f"  {prefix[m] - prefix[m - 60]:16.1f}  {burn_rate(prefix, m, 60):8.1f}")


if __name__ == "__main__":
    main()
