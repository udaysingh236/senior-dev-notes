"""What a client does with a response: three small demos, standard library only.

1. Status codes and Problem Details: decide the next action from the status and the problem type.
2. Changing responses: a strict decoder and a tolerant decoder read an order with a new status.
3. Lists: offset and cursor pagination while orders are added and deleted between pages.

Run: python responses_demo.py
"""

import json
from enum import Enum

# 1. What to do next -----------------------------------------------------------------------

RETRY_LATER = {429, 503}          # wait (Retry-After), then send the same request
RETRY_IF_IDEMPOTENT = {502, 504}  # the server behind the gateway may have done the work
READ_AGAIN = {409, 412}           # the data changed: read it again, redo the change
FIX_REQUEST = {400, 404, 405, 415, 422}


def next_action(status: int, idempotent: bool, problem: dict | None = None) -> str:
    """Decide what a client program does next. Branch on numbers and on problem['type'], never on text."""
    if 200 <= status < 300:
        return "done"
    if status in RETRY_LATER:
        return "wait, then retry"
    if status in RETRY_IF_IDEMPOTENT:
        return "wait, then retry" if idempotent else "do not resend; check what happened"
    if status in READ_AGAIN:
        return "read again, redo the change"
    if status == 401:
        return "get new credentials"
    if status in FIX_REQUEST:
        kind = (problem or {}).get("type", "").rsplit("/", 1)[-1]
        return f"fix the request ({kind})" if kind else "fix the request"
    if status in (403, 410):
        return "stop"
    return "retry later" if status >= 500 else "stop"


# 2. A new value in an old app ---------------------------------------------------------------

class Status(Enum):  # from enum import Enum
    PENDING = "pending"
    PAID = "paid"
    SHIPPED = "shipped"
    UNKNOWN = "unknown"  # the tolerant reader's way out


def decode_strict(text: str) -> dict:
    order = json.loads(text)
    order["status"] = Status(order["status"])  # raises ValueError on a value it does not know
    return order


def decode_tolerant(text: str) -> dict:
    order = json.loads(text)
    try:
        order["status"] = Status(order["status"])
    except ValueError:
        order["status"] = Status.UNKNOWN  # show "other", keep going
    return order


# 3. Lists in pages --------------------------------------------------------------------------

def offset_page(orders: list[int], offset: int, limit: int) -> list[int]:
    return orders[offset:offset + limit]  # "skip offset items, return the next limit"


def cursor_page(orders: list[int], after: int | None, limit: int) -> list[int]:
    # Newest first, so "after order 9005" means "IDs smaller than 9005".
    # A database does this with an index: WHERE id < 9005 ORDER BY id DESC LIMIT 2.
    rest = orders if after is None else [o for o in orders if o < after]
    return rest[:limit]


def main() -> None:
    print("1. What to do next")
    responses = [
        ("POST /payments", 201, False, None),
        ("POST /payments", 422, False, {"type": "https://api.example.in/problems/invalid-amount"}),
        ("PUT /products/42", 412, True, {"type": "https://api.example.in/problems/stale-version"}),
        ("GET /orders/9001", 503, True, None),
        ("GET /orders/9001", 504, True, None),
        ("POST /payments", 504, False, None),
        ("GET /orders/9999", 404, True, None),
    ]
    for request, status, idempotent, problem in responses:
        print(f"   {request:<18} {status} -> {next_action(status, idempotent, problem)}")

    print("2. The server adds status 'on_hold'")
    new_order = '{"id": "9001", "status": "on_hold", "total": 1199}'
    try:
        decode_strict(new_order)
    except ValueError as err:
        print(f"   strict decoder:   error: {err}   <- the whole order fails")
    print(f"   tolerant decoder: status = {decode_tolerant(new_order)['status'].value}, total = 1199")

    print("3. Pages of 2, newest first; order 9007 arrives after page 1")
    orders = [9006, 9005, 9004, 9003, 9002, 9001]
    page1 = offset_page(orders, 0, 2)
    print(f"   page 1: {page1}")
    orders.insert(0, 9007)
    print(f"   offset=2: {offset_page(orders, 2, 2)}   <- 9005 again")
    print(f"   after={page1[-1]}: {cursor_page(orders, page1[-1], 2)}")

    print("   Same start; order 9006 is deleted after page 1")
    orders = [9006, 9005, 9004, 9003, 9002, 9001]
    page1 = offset_page(orders, 0, 2)
    orders.remove(9006)
    print(f"   offset=2: {offset_page(orders, 2, 2)}   <- 9004 skipped")
    print(f"   after={page1[-1]}: {cursor_page(orders, page1[-1], 2)}")


if __name__ == "__main__":
    main()
