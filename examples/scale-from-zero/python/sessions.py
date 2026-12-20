"""Three ways to keep a login when a load balancer spreads clicks over several app servers.

Run: python3 sessions.py
The "servers" are objects in one process so the demo needs no network; each object's
dictionary stands for that server's private memory.
"""
import hashlib
import hmac
import itertools
import time


# 1. Naive: each server keeps sessions in its own memory.
class MemoryServer:
    def __init__(self, name: str) -> None:
        self.name = name
        self.sessions: dict[str, str] = {}  # session id -> user, visible to THIS server only

    def login(self, user: str) -> str:
        session_id = f"s{len(self.sessions) + 1}-{user}"
        self.sessions[session_id] = user
        return session_id  # the browser keeps this in a cookie

    def whoami(self, cookie: str) -> str | None:
        return self.sessions.get(cookie)  # None on every other server


# 2. Correct: every server reads one shared store (Redis or a database table in production).
class SharedStoreServer:
    def __init__(self, name: str, store: dict[str, str]) -> None:
        self.name = name
        self.store = store  # the SAME object for all servers

    def login(self, user: str) -> str:
        session_id = f"s{len(self.store) + 1}-{user}"
        self.store[session_id] = user
        return session_id

    def whoami(self, cookie: str) -> str | None:
        return self.store.get(cookie)


# 3. Production-shaped: no store at all. The cookie carries the user and an expiry time,
#    plus a signature that only servers holding SECRET can make (an HMAC).
SECRET = b"demo-only-load-a-real-secret-from-your-secret-store"


def _signature(payload: str) -> str:
    return hmac.new(SECRET, payload.encode(), hashlib.sha256).hexdigest()


class SignedCookieServer:
    def __init__(self, name: str, ttl_s: int = 3600) -> None:
        self.name = name
        self.ttl_s = ttl_s

    def login(self, user: str, now: float | None = None) -> str:
        expires = int((now or time.time()) + self.ttl_s)
        payload = f"{user}|{expires}"
        return f"{payload}|{_signature(payload)}"

    def whoami(self, cookie: str, now: float | None = None) -> str | None:
        try:
            user, expires, sig = cookie.rsplit("|", 2)
        except ValueError:
            return None
        if not hmac.compare_digest(sig, _signature(f"{user}|{expires}")):
            return None  # changed by someone without the secret
        if int(expires) < (now or time.time()):
            return None  # expired
        return user


def six_clicks(servers: list) -> list[str]:
    """Click 1 logs in; clicks 2-6 ask 'who am I?'. The balancer takes turns."""
    balancer = itertools.cycle(servers)
    first = next(balancer)
    cookie = first.login("asha")
    rows = [f"click 1 -> {first.name}: logged in"]
    for click in range(2, 7):
        server = next(balancer)
        user = server.whoami(cookie)
        rows.append(f"click {click} -> {server.name}: " + (f"hello {user}" if user else "LOGIN PAGE"))
    return rows


if __name__ == "__main__":
    names = ["server-1", "server-2", "server-3"]
    store: dict[str, str] = {}
    for title, servers in [
        ("sessions in each server's memory", [MemoryServer(n) for n in names]),
        ("sessions in a shared store", [SharedStoreServer(n, store) for n in names]),
        ("signed cookie, no store", [SignedCookieServer(n) for n in names]),
    ]:
        rows = six_clicks(servers)
        bounced = sum("LOGIN PAGE" in r for r in rows)
        print(f"{title}: {bounced} of 6 clicks bounced to the login page")
        for r in rows:
            print("   ", r)

    s = SignedCookieServer("server-1")
    cookie = s.login("asha", now=1_000_000)
    forged = cookie.replace("asha", "admin", 1)
    print("signed cookie checks:")
    print("    genuine, in time  ->", s.whoami(cookie, now=1_000_100))
    print("    user changed      ->", s.whoami(forged, now=1_000_100))
    print("    after expiry      ->", s.whoami(cookie, now=1_000_000 + 3601))
