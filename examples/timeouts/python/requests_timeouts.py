"""What the two numbers in requests' timeout=(connect, read) limit.

Needs the requests library (pip install requests), because it is the HTTP client most Python code
uses. Starts a small local server with two endpoints:
  /silent  answers nothing for 6 s, then sends its answer
  /drip    answers at once, then sends a 20-byte body one byte a second

    python3 requests_timeouts.py      # about 25 s
"""

import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import requests


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args) -> None:  # keep the output readable
        pass

    def do_GET(self) -> None:
        try:
            if self.path == "/silent":
                time.sleep(6)
                self.send_response(200)
                self.send_header("Content-Length", "2")
                self.end_headers()
                self.wfile.write(b"ok")
                return
            self.send_response(200)
            self.send_header("Content-Length", "20")
            self.end_headers()
            for _ in range(20):
                time.sleep(1)
                self.wfile.write(b".")
                self.wfile.flush()
        except OSError:  # the client hung up
            pass


def timed(label: str, url: str) -> None:
    start = time.monotonic()
    try:
        # timeout=(connect, read), in seconds
        resp = requests.get(url, timeout=(1.05, 3))
        outcome = f"got {len(resp.content)} bytes, no error"
    except requests.exceptions.Timeout as err:
        outcome = type(err).__name__
    print(f"   [{time.monotonic() - start:5.1f}s] {label}: {outcome}", flush=True)


def main() -> None:
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_address[1]}"
    print("requests.get(url, timeout=(1.05, 3))")
    timed("a server silent for 6 s", base + "/silent")
    timed("a server sending 20 bytes, one a second", base + "/drip")
    server.shutdown()


if __name__ == "__main__":
    main()
