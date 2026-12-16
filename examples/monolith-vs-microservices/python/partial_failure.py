"""One "place order" that charges the customer and then fails to save the order.

In the monolith both writes sit in one database transaction, so the failure undoes the charge.
With microservices the charge and the order live in two databases owned by two services:
no transaction covers both, and the customer is charged for an order that does not exist,
unless the caller undoes the charge itself (a compensating step).

Run: python3 partial_failure.py
"""
import sqlite3


class OrdersDown(Exception):
    """The order could not be saved (a crash, a timeout, a full disk...)."""


def tables(db: sqlite3.Connection, *names: str) -> sqlite3.Connection:
    for name in names:
        db.execute(f"CREATE TABLE {name} (id INTEGER PRIMARY KEY, amount INTEGER)")
    return db


def count(db: sqlite3.Connection, table: str) -> int:
    return db.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]


# --- Monolith: one database, one transaction around both writes. ----------------------------
def monolith(orders_fail: bool) -> str:
    db = tables(sqlite3.connect(":memory:"), "payments", "orders")
    try:
        with db:  # BEGIN ... COMMIT, or ROLLBACK if anything inside raises
            db.execute("INSERT INTO payments (amount) VALUES (120)")
            if orders_fail:
                raise OrdersDown()
            db.execute("INSERT INTO orders (amount) VALUES (120)")
    except OrdersDown:
        pass
    return f"money kept ₹{120 * count(db, 'payments')}, orders saved {count(db, 'orders')}"


# --- Microservices: the payments service and the orders service each own a database. --------
def microservices(orders_fail: bool, compensate: bool) -> str:
    payments_db = tables(sqlite3.connect(":memory:"), "payments", "refunds")
    orders_db = tables(sqlite3.connect(":memory:"), "orders")

    with payments_db:  # step 1: the payments service charges and commits on its own
        payment_id = payments_db.execute(
            "INSERT INTO payments (amount) VALUES (120)").lastrowid
    try:
        with orders_db:  # step 2: the orders service saves the order
            if orders_fail:
                raise OrdersDown()
            orders_db.execute("INSERT INTO orders (amount) VALUES (120)")
    except OrdersDown:
        if compensate:  # step 2 failed: undo step 1 with a refund, a new write
            with payments_db:
                payments_db.execute(
                    "INSERT INTO refunds (id, amount) VALUES (?, 120)", (payment_id,))
    charged = count(payments_db, "payments") - count(payments_db, "refunds")
    return f"money kept ₹{120 * charged}, orders saved {count(orders_db, 'orders')}"


if __name__ == "__main__":
    rows = [
        ("monolith, all good", monolith(orders_fail=False)),
        ("monolith, orders fails", monolith(orders_fail=True)),
        ("microservices, all good", microservices(False, compensate=False)),
        ("microservices, orders fails", microservices(True, compensate=False)),
        ("  ... with a refund step", microservices(True, compensate=True)),
    ]
    for name, result in rows:
        print(f"{name:<30}{result}")
