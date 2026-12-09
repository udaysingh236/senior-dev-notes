"""TOTP from scratch (RFC 4226 + RFC 6238), and three server-side verifiers.

Standard library only. Run: python3 totp.py

Sections:
  0. The RFC test vectors, as a check that hotp() and totp() are right
  1. Dynamic truncation, one byte at a time, for counter 0
  2. From the clock to the counter
  3. Naive vs windowed verifier: a code typed across a 30 s boundary
  4. Replay: the same code twice in one step
  5. Clock drift over 90 days: fixed window vs drift tracking
  6. Guessing odds for window sizes and attempt limits
  7. HOTP: a button counter that runs ahead of the server
  8. The replay guard, one login at a time
  9. Attempt limits: what an attacker gets in a day, a week and a year
 10. A phone clock set 5 minutes fast
 11. The verifier's two limits against a patient attacker, over 30 days

The clock is passed in as a number, so nothing here sleeps.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import math
import struct
from dataclasses import dataclass

STEP = 30  # seconds per time step (RFC 6238 default)
DIGITS = 6


# --- the algorithm ---------------------------------------------------------------------------

def hotp(secret: bytes, counter: int, digits: int = DIGITS) -> str:
    """RFC 4226: HMAC the 8-byte counter, take 4 bytes at an offset, keep the last digits."""
    mac = hmac.new(secret, struct.pack(">Q", counter), "sha1").digest()
    offset = mac[-1] & 0x0F  # low 4 bits of the last byte: 0..15
    number = int.from_bytes(mac[offset:offset + 4], "big") & 0x7FFFFFFF  # drop the top bit
    return str(number % 10**digits).zfill(digits)  # a string: keep leading zeros


def totp(secret: bytes, unix_time: float, digits: int = DIGITS) -> str:
    """RFC 6238: HOTP where the counter is the number of 30 s steps since 1970-01-01 UTC."""
    return hotp(secret, int(unix_time // STEP), digits)


def secret_from_base32(text: str) -> bytes:
    """The QR code carries the secret in Base32 without '=' padding; put the padding back."""
    text = text.replace(" ", "").upper()
    return base64.b32decode(text + "=" * (-len(text) % 8))


# --- three verifiers ------------------------------------------------------------------------

def verify_naive(secret: bytes, code: str, now: float) -> bool:
    """Accept only the code for the server's current step."""
    return hmac.compare_digest(totp(secret, now), code)


def verify_window(secret: bytes, code: str, now: float, window: int = 1) -> bool:
    """Also accept the codes of `window` steps before and after (RFC 6238, section 5.2)."""
    step = int(now // STEP)
    return any(hmac.compare_digest(hotp(secret, step + k), code) for k in range(-window, window + 1))


@dataclass
class Enrollment:
    """What the server keeps per user. In a database: one row, secret encrypted at rest."""
    secret: bytes
    last_step: int = -1       # highest step ever accepted: the replay guard
    drift: int = 0            # learned offset of the phone's clock, in steps
    failures: int = 0         # failed attempts in a row; a correct code resets it
    budget_used: int = 0      # failures in the current 30-day block; a correct code does NOT reset it
    budget_start: float = 0.0 # when the current 30-day block began (Unix time)

MAX_FAILURES = 100            # in a row (NIST SP 800-63B-4)
BUDGET = 100                  # per 30 days, so resets by the real user's logins do not help a guesser
BUDGET_PERIOD = 30 * 86400    # 30 days, in seconds

def verify(e: Enrollment, code: str, now: float, window: int = 1, fallback: bool = True) -> str:
    if now - e.budget_start >= BUDGET_PERIOD:
        e.budget_start, e.budget_used = now, 0  # a new 30-day block
    if e.failures >= MAX_FAILURES or e.budget_used >= BUDGET:
        return "locked"  # unlock only after a password reset: someone else knows the password
    server_step = int(now // STEP)
    centre = server_step + e.drift
    steps = {centre + k for k in range(-window, window + 1)}
    if fallback:  # the phone may have corrected its clock since the drift was learned
        steps |= {server_step + k for k in range(-window, window + 1)}
    for step in sorted(steps, key=lambda s: (abs(s - centre), s)):  # most likely step first
        if step <= e.last_step:
            continue  # this step, or a later one, was already used: a replay
        if hmac.compare_digest(hotp(e.secret, step), code):
            # In SQL: one conditional UPDATE ... WHERE last_step < :step (see the page)
            e.last_step, e.drift, e.failures = step, step - server_step, 0
            return "ok"
    e.failures += 1
    e.budget_used += 1
    return "rejected"


# --- experiments ------------------------------------------------------------------------------

def section(title: str) -> None:
    print(f"\n== {title} ==")


def main() -> None:
    section("0. RFC test vectors")
    rfc_secret = b"12345678901234567890"
    got = [hotp(rfc_secret, c) for c in range(10)]
    want = ["755224", "287082", "359152", "969429", "338314",
            "254676", "287922", "162583", "399871", "520489"]
    print("RFC 4226 HOTP counters 0-9:", "ok" if got == want else f"MISMATCH {got}")
    vectors = {59: "94287082", 1111111109: "07081804", 1234567890: "89005924",
               2000000000: "69279037", 20000000000: "65353130"}
    ok = all(totp(rfc_secret, t, digits=8) == code for t, code in vectors.items())
    print("RFC 6238 TOTP SHA-1, 8 digits, 5 times:", "ok" if ok else "MISMATCH")

    section("1. Dynamic truncation, counter 0")
    mac = hmac.new(rfc_secret, struct.pack(">Q", 0), "sha1").digest()
    print("counter bytes :", struct.pack(">Q", 0).hex(" "))
    print("HMAC-SHA1     :", mac.hex(" "))
    offset = mac[-1] & 0x0F
    chunk = mac[offset:offset + 4]
    number = int.from_bytes(chunk, "big") & 0x7FFFFFFF
    print(f"last byte {mac[-1]:#04x} -> offset {offset}")
    print(f"bytes {offset}-{offset + 3}     : {chunk.hex(' ')} -> top bit cleared -> {number:,}")
    print(f"{number:,} mod 1,000,000 = {number % 10**6:06d}")

    section("2. From the clock to the counter")
    demo = secret_from_base32("ONSW42LPOJSGK5TON52GK4ZNMRSW23ZB")  # demo secret, never reuse
    now = 1793961737  # 2026-11-06 10:42:17 UTC
    print(f"unix time {now} // {STEP} = step {now // STEP}, {now % STEP} s into it")
    for t in (now, now + 12, now + 13, now + 43):
        print(f"  t = {t} (step {t // STEP}) -> {totp(demo, t)}")

    section("3. A code typed across a step boundary")
    read_at = 1793961749  # 29 s into step 59798724
    code = totp(demo, read_at)
    for delay in (0, 4, 15, 35, 65):
        arrive = read_at + delay
        print(f"  read at :{read_at % 60:02d}, arrives {delay:>2} s later -> "
              f"naive {'ok' if verify_naive(demo, code, arrive) else 'REJECTED':8} "
              f"window +-1 {'ok' if verify_window(demo, code, arrive) else 'REJECTED'}")

    section("4. Replay: the same code twice")
    e = Enrollment(demo)
    code = totp(demo, now)
    print("  first use      :", verify(e, code, now))
    print("  same code, +5 s:", verify(e, code, now + 5), " (a phished code replayed)")
    print("  window-only verifier would say:", "ok" if verify_window(demo, code, now + 5) else "rejected")

    section("5. Phone clock gains 2 s a day; the user logs in every 3 days")
    fixed_fail = tracked_fail = 0
    tracked = Enrollment(demo)
    for day in range(0, 91, 3):
        server = now + day * 86400
        phone = server + 2 * day  # the phone's clock runs ahead
        code = totp(demo, phone)
        fixed_ok = verify_window(demo, code, server)
        tracked_ok = verify(tracked, code, server) == "ok"
        fixed_fail += not fixed_ok
        tracked_fail += not tracked_ok
        if day % 15 == 0:
            print(f"  day {day:>2}: phone ahead {2 * day:>3} s -> fixed window "
                  f"{'ok' if fixed_ok else 'REJECTED':8} tracked {'ok' if tracked_ok else 'REJECTED':8}"
                  f" (learned drift {tracked.drift:+d} steps)")
    print(f"  failed logins out of 31: fixed window {fixed_fail}, drift tracking {tracked_fail}")

    print("  day 93: the phone corrects its clock (back online); learned drift is now wrong")
    no_fallback = Enrollment(demo, last_step=tracked.last_step, drift=tracked.drift)
    for attempt in (1, 2):
        server = now + 93 * 86400 + attempt * 60
        code = totp(demo, server)  # phone and server agree again
        print(f"    login {attempt}: drift only -> {verify(no_fallback, code, server, fallback=False):8}"
              f" drift + fallback -> {verify(tracked, code, server)} (drift now {tracked.drift:+d})")

    section("6. Guessing odds (6 digits)")
    for window in (0, 1, 2):
        valid = 2 * window + 1
        p = valid / 10**DIGITS
        half = math.log(2) / -math.log1p(-p)
        print(f"  window +-{window}: {valid} valid code{"s" if valid > 1 else ""}, 1 guess = {p:.4%}, "
              f"100 guesses = {1 - (1 - p) ** 100:.3%}, 50% after {half:,.0f} guesses")


    section("7. HOTP: a button counter that runs ahead of the server")
    def hotp_login(server_next: int, code: str, look_ahead: int) -> int | None:
        """Try counters server_next .. server_next + look_ahead - 1; return the new server_next."""
        for c in range(server_next, server_next + look_ahead):
            if hmac.compare_digest(hotp(demo, c), code):
                return c + 1
        return None
    phone_next = server_next = 0
    code = hotp(demo, phone_next); phone_next += 1           # press once
    server_next = hotp_login(server_next, code, 3)            # log in with it
    print(f"  press, log in       : counter 0 used, phone next {phone_next}, server next {server_next}")
    for _ in range(5):
        hotp(demo, phone_next); phone_next += 1               # five presses, no login
    print(f"  5 presses, no login : phone next {phone_next}, server next {server_next}")
    code = hotp(demo, phone_next); used = phone_next; phone_next += 1
    for look_ahead in (3, 10):
        result = hotp_login(server_next, code, look_ahead)
        tried = f"{server_next}-{server_next + look_ahead - 1}"
        print(f"  press, log in       : counter {used} used, server tries {tried:5} (look-ahead {look_ahead:>2}) -> "
              + ("rejected" if result is None else f"ok, server next {result}"))

    section("8. The replay guard, one login at a time")
    e = Enrollment(demo, last_step=59798720)  # Asha's last login was a few minutes ago
    t0 = 1793961720  # 10:42:00 UTC, start of step 59798724
    events = [
        ("10:42:21", t0 + 21, totp(demo, t0 + 17), "Asha types the code she read at 10:42:17"),
        ("10:42:25", t0 + 25, totp(demo, t0 - 10), "an older code, from a screenshot at 10:41:50"),
        ("10:42:40", t0 + 40, totp(demo, t0 + 17), "the same code again, from over her shoulder"),
        ("10:43:05", t0 + 65, totp(demo, t0 + 62), "Asha logs in again with the newest code"),
    ]
    for clock, t, code, who in events:
        before = e.last_step
        result = verify(e, code, t)
        step = next(s for s in range(t // STEP - 3, t // STEP + 3) if hotp(demo, s) == code)
        print(f"  {clock} {code} (step ...{step % 1000}) server step ...{(t // STEP) % 1000}, "
              f"last_step ...{before % 1000} -> {result:8} last_step ...{e.last_step % 1000}  ({who})")

    section("9. Attempt limits: what an attacker gets (window +-1, 10 guesses a minute)")
    p = 3 / 10**DIGITS
    def chance(guesses: int) -> str:
        return f"{guesses:,} guesses -> {1 - (1 - p) ** guesses:.2%}"
    print("  no limit, one day   :", chance(10 * 60 * 24))
    print("  no limit, one week  :", chance(10 * 60 * 24 * 7))
    print("  100 in a row, ever  :", chance(100))
    print("  in a row, reset by 3 logins a day, one year:", chance(99 * 3 * 365))
    print("  in a row, reset by 2 logins a day, one year:", chance(99 * 2 * 365))
    blocks = -(-365 // 30)  # 30-day blocks that start within a year
    print(f"  plus 100 per 30 days, one year ({blocks} blocks):", chance(99 * blocks))

    section("10. A phone clock set 5 minutes fast")
    phone = now + 5 * 60
    code = totp(demo, phone)
    print(f"  phone step {phone // STEP} shows {code}; server step {now // STEP} "
          f"accepts {', '.join(hotp(demo, now // STEP + k) for k in (-1, 0, 1))} -> "
          f"{'ok' if verify_window(demo, code, now) else 'REJECTED'}")

    section("11. The verifier's two limits against a patient attacker, over 30 days")
    global BUDGET
    for budget, label in ((10**9, "in a row only  "), (100, "plus 100/30 days")):
        BUDGET = budget
        e = Enrollment(demo, budget_start=now)
        checked = asha_ok = 0
        for day in range(30):
            for login in range(3):  # Asha logs in 3 times a day; before each, the attacker guesses
                t = now + day * 86400 + login * 28800
                while e.failures < MAX_FAILURES - 1 and e.budget_used < BUDGET - 1:
                    verify(e, "xxxxxx", t)  # a wrong guess: the attacker stops one short of a lock
                    checked += 1
                asha_ok += verify(e, totp(demo, t + 60), t + 60) == "ok"
        print(f"  {label}: wrong guesses checked {checked:>5,}, Asha's logins ok {asha_ok} of 90")
    BUDGET = 100


if __name__ == "__main__":
    main()
