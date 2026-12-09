"""Why a global variable cannot carry the request ID, and a context variable can.

Two requests are handled at the same time. While one waits for Payments, the server works on the
other. With one global variable, the second request overwrites the first one's ID, and the first
request's line carries the wrong ID. With a ContextVar, each request sees its own value.

Run: python3 context_demo.py   (standard library only, Python 3.11+)
"""
import asyncio
import contextvars

current_request_id = "-"  # one global for the whole program
request_id: contextvars.ContextVar[str] = contextvars.ContextVar("request_id", default="-")


async def handle_with_global(rid: str, payment_wait_s: float) -> None:
    global current_request_id
    current_request_id = rid                 # set when the request arrives
    await asyncio.sleep(payment_wait_s)      # waits for Payments; the other request runs meanwhile
    print(f"  request {rid} writes a line tagged {current_request_id}")


async def handle_with_contextvar(rid: str, payment_wait_s: float) -> None:
    request_id.set(rid)                      # set when the request arrives
    await asyncio.sleep(payment_wait_s)
    print(f"  request {rid} writes a line tagged {request_id.get()}")


async def main() -> None:
    print("One global variable:")
    # req-7f3a arrives first and waits 20 ms; req-9c21 arrives next and waits 10 ms.
    await asyncio.gather(handle_with_global("req-7f3a", 0.020), handle_with_global("req-9c21", 0.010))
    print("A context variable:")
    await asyncio.gather(handle_with_contextvar("req-7f3a", 0.020), handle_with_contextvar("req-9c21", 0.010))


if __name__ == "__main__":
    asyncio.run(main())
