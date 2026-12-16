"""A module boundary that can stay in-process or move behind the network without the caller
changing. This is the core habit of a modular monolith: the orders code talks to payments
only through the `Payments` interface, so payments can later become its own service.

Run: python3 boundary.py
"""
import json
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Protocol


class PaymentsUnavailable(Exception):
    """Payments did not answer in time. The caller decides: retry, queue, or tell the user."""


class Payments(Protocol):
    def charge(self, order_id: int, amount: int) -> str: ...


class LocalPayments:
    """Payments as a module inside the same process: a plain function call."""

    def charge(self, order_id: int, amount: int) -> str:
        return f"pay-{order_id}"


class HttpPayments:
    """Payments as a separate service. Same method, but now it can be slow or fail."""

    def __init__(self, base_url: str, timeout_s: float = 0.5):
        self.base_url, self.timeout_s = base_url, timeout_s

    def charge(self, order_id: int, amount: int) -> str:
        body = json.dumps({"order_id": order_id, "amount": amount}).encode()
        req = urllib.request.Request(f"{self.base_url}/charge", body,
                                     {"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout_s) as resp:
                return json.loads(resp.read())["payment_id"]
        except (urllib.error.URLError, TimeoutError) as err:
            raise PaymentsUnavailable(str(err)) from err


def place_order(payments: Payments, order_id: int, amount: int) -> str:
    """Orders code. It knows the interface, not where payments runs."""
    try:
        return f"order {order_id} paid with {payments.charge(order_id, amount)}"
    except PaymentsUnavailable:
        return f"order {order_id} saved as 'payment pending'"


# --- A payments service to call, with a switch to make it slow. ------------------------------
SLOW = {"seconds": 0.0}


class PaymentsHandler(BaseHTTPRequestHandler):
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        time.sleep(SLOW["seconds"])
        out = json.dumps({"payment_id": f"pay-{body['order_id']}"}).encode()
        try:
            self.send_response(200)
            self.send_header("Content-Length", str(len(out)))
            self.end_headers()
            self.wfile.write(out)
        except BrokenPipeError:  # the caller already gave up
            pass

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", 0), PaymentsHandler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    remote = HttpPayments(f"http://127.0.0.1:{server.server_address[1]}", timeout_s=0.5)

    cases = [("in-process", LocalPayments(), 0.0),
             ("over HTTP, healthy", remote, 0.0),
             ("over HTTP, takes 2 s", remote, 2.0)]
    for order_id, (name, payments, delay) in enumerate(cases, start=101):
        SLOW["seconds"] = delay
        start = time.perf_counter()
        result = place_order(payments, order_id, 120)
        took = (time.perf_counter() - start) * 1000
        print(f"{name:<22}{took:>9.2f} ms   {result}")
