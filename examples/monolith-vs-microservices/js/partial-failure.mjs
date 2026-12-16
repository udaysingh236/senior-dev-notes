// One "place order" that charges the customer and then fails to save the order.
// In the monolith both writes sit in one database transaction, so the failure undoes the
// charge. With microservices the charge and the order live in two databases owned by two
// services: no transaction covers both, and the customer is charged for an order that does
// not exist, unless the caller undoes the charge itself (a compensating step).
// Run: node --no-warnings partial-failure.mjs
import { DatabaseSync } from 'node:sqlite';

class OrdersDown extends Error {}

function tables(...names) {
  const db = new DatabaseSync(':memory:');
  for (const name of names) db.exec(`CREATE TABLE ${name} (id INTEGER PRIMARY KEY, amount INTEGER)`);
  return db;
}
const count = (db, table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;

// Runs fn inside BEGIN ... COMMIT, or ROLLBACK if fn throws.
function transaction(db, fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// --- Monolith: one database, one transaction around both writes. ----------------------------
function monolith(ordersFail) {
  const db = tables('payments', 'orders');
  try {
    transaction(db, () => {
      db.exec('INSERT INTO payments (amount) VALUES (120)');
      if (ordersFail) throw new OrdersDown();
      db.exec('INSERT INTO orders (amount) VALUES (120)');
    });
  } catch (err) {
    if (!(err instanceof OrdersDown)) throw err;
  }
  return `money kept ₹${120 * count(db, 'payments')}, orders saved ${count(db, 'orders')}`;
}

// --- Microservices: the payments service and the orders service each own a database. --------
function microservices(ordersFail, compensate) {
  const paymentsDb = tables('payments', 'refunds');
  const ordersDb = tables('orders');

  // step 1: the payments service charges and commits on its own
  const paymentId = transaction(paymentsDb, () =>
    paymentsDb.prepare('INSERT INTO payments (amount) VALUES (120)').run().lastInsertRowid);
  try {
    transaction(ordersDb, () => { // step 2: the orders service saves the order
      if (ordersFail) throw new OrdersDown();
      ordersDb.exec('INSERT INTO orders (amount) VALUES (120)');
    });
  } catch (err) {
    if (!(err instanceof OrdersDown)) throw err;
    if (compensate) { // step 2 failed: undo step 1 with a refund, a new write
      transaction(paymentsDb, () =>
        paymentsDb.prepare('INSERT INTO refunds (id, amount) VALUES (?, 120)').run(paymentId));
    }
  }
  const charged = count(paymentsDb, 'payments') - count(paymentsDb, 'refunds');
  return `money kept ₹${120 * charged}, orders saved ${count(ordersDb, 'orders')}`;
}

const rows = [
  ['monolith, all good', monolith(false)],
  ['monolith, orders fails', monolith(true)],
  ['microservices, all good', microservices(false, false)],
  ['microservices, orders fails', microservices(true, false)],
  ['  ... with a refund step', microservices(true, true)],
];
for (const [name, result] of rows) console.log(name.padEnd(30) + result);
