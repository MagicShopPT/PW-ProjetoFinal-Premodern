import test from 'node:test'
import assert from 'node:assert/strict'
import { openDatabase } from '../db/connection.js'
import { initialize } from '../db/init.js'
import { prepareDemo } from '../db/demo.js'
import { verifyPassword } from '../services/passwords.js'

test('demonstração isolada: perfis utilizáveis, artigos variados e histórico coerente', async t => {
  const db = openDatabase(':memory:')
  t.after(() => db.close())
  initialize(db)
  const credentials = await prepareDemo(db)
  const count = sql => db.prepare(sql).pluck().get()
  assert.equal(credentials.length, 4)
  assert.equal(new Set(credentials.map(account => account.password)).size, 4)
  for (const { email, password } of credentials) {
    assert.match(email, /@example\.invalid$/)
    const account = db.prepare('SELECT password_hash FROM users WHERE email = ?').get(email)
    assert.ok(await verifyPassword(password, account.password_hash))
  }
  assert.equal(count("SELECT count(*) FROM users WHERE role = 'buyer'"), 2)
  assert.equal(count("SELECT count(*) FROM users WHERE role = 'seller'"), 2)
  assert.equal(count('SELECT count(*) FROM categories'), 6)
  assert.equal(count('SELECT count(*) FROM products WHERE is_active = 1'), 9)
  assert.equal(count('SELECT count(*) FROM products WHERE is_active = 0'), 1)
  assert.equal(count('SELECT count(*) FROM products WHERE stock = 0 AND is_active = 1'), 1)
  assert.equal(count('SELECT count(*) FROM orders'), 4)
  assert.equal(count('SELECT count(DISTINCT status) FROM orders'), 3)
  assert.equal(count('SELECT count(*) FROM (SELECT order_id FROM order_items GROUP BY order_id HAVING count(DISTINCT seller_id) > 1)'), 1)
  assert.equal(count(`SELECT count(*) FROM orders o WHERE total_cents <>
    (SELECT SUM(subtotal_cents) FROM order_items WHERE order_id = o.id)`), 0)
  assert.equal(count('SELECT count(*) FROM favorites'), 2)
  assert.equal(count('SELECT count(*) FROM reviews'), 2)
  assert.equal(count('SELECT stock FROM products WHERE id = 1'), 10)
  assert.deepEqual(db.pragma('foreign_key_check'), [])
  assert.equal(db.pragma('integrity_check', { simple: true }), 'ok')
})

test('uma base já povoada recusa nova demonstração sem substituir os dados', async t => {
  const db = openDatabase(':memory:')
  t.after(() => db.close())
  initialize(db)
  db.exec("INSERT INTO categories(name, slug) VALUES ('Ensaio', 'ensaio')")
  const snapshot = db.serialize()
  await assert.rejects(prepareDemo(db))
  assert.deepEqual(db.serialize(), snapshot)
})
