"""What one "place order" costs when its three steps are function calls, and when they are
HTTP calls to three small services on the same machine.

Run: python3 call_cost.py
"""
import json
import statistics
import threading
import time
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

# --- The business logic. The same three functions serve both designs. ---------------------
PRICES = {"masala-dosa": 120, "filter-coffee": 40}


def menu_price(item: str) -> int:
    return PRICES[item]


def create_order(item: str, price: int) -> dict:
    return {"order_id": 1, "item": item, "price": price}


def charge(order: dict) -> dict:
    return {"paid": order["price"]}


# --- Design 1: a monolith. One process; each step is a function call. ----------------------
def place_order_monolith(item: str) -> dict:
    price = menu_price(item)
    order = create_order(item, price)
    return charge(order)


# --- Design 2: microservices. Each step lives in its own server, reached over HTTP. --------
def serve(handler_fn) -> str:
    """Starts a tiny JSON-over-HTTP service on a free port and returns its URL."""

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            out = json.dumps(handler_fn(body)).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)

        def log_message(self, *args):  # keep the output quiet
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{server.server_address[1]}"


MENU = serve(lambda b: {"price": menu_price(b["item"])})
ORDERS = serve(lambda b: create_order(b["item"], b["price"]))
PAYMENTS = serve(lambda b: charge(b))


def call(url: str, payload: dict) -> dict:
    req = urllib.request.Request(url, json.dumps(payload).encode(),
                                 {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=2) as resp:
        return json.loads(resp.read())


def place_order_microservices(item: str) -> dict:
    price = call(MENU, {"item": item})["price"]
    order = call(ORDERS, {"item": item, "price": price})
    return call(PAYMENTS, order)


# --- Measure both. ---------------------------------------------------------------------------
def measure(fn, runs: int) -> tuple[float, float]:
    times = []
    for _ in range(runs):
        start = time.perf_counter()
        fn("masala-dosa")
        times.append((time.perf_counter() - start) * 1000)  # ms
    times.sort()
    return statistics.median(times), times[int(runs * 0.99)]


if __name__ == "__main__":
    assert place_order_monolith("masala-dosa") == place_order_microservices("masala-dosa")
    mono = measure(place_order_monolith, 20_000)
    micro = measure(place_order_microservices, 2_000)
    print(f"{'design':<15}{'median':>12}{'p99':>12}")
    print(f"{'monolith':<15}{mono[0]:>9.4f} ms{mono[1]:>9.4f} ms")
    print(f"{'microservices':<15}{micro[0]:>9.4f} ms{micro[1]:>9.4f} ms")
    print(f"microservices median is {micro[0] / mono[0]:,.0f} times the monolith's")
