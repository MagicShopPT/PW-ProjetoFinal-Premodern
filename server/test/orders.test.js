import test, { before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../app.js'
import { initialize } from '../db/init.js'
import { openDatabase } from '../db/connection.js'
import { createDemoAccounts } from '../db/demo.js'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { seedCatalog } from '../db/catalog.js'

const origin = 'http://127.0.0.1:5173'
const db = openDatabase(':memory:')
const app = createApp({ db, origin, secure: false, secret: randomBytes(32) })
let server, base, buyer, second, seller, other, first, next, accounts

async function request(path, method = 'GET', body = {}, cookie = '', headers = {}, url = base) {
  const response = await fetch(url + path, {
    method,
    headers: { Origin: origin, 'X-PW-Request': '1', 'Content-Type': 'application/json', Cookie: cookie, ...headers },
    body: method === 'GET' ? undefined : JSON.stringify(body),
  })
  assert.match(response.headers.get('content-type'), /application\/json/)
  const json = await response.json()
  if (!response.ok) {
    assert.equal(typeof json.error, 'string')
    assert.doesNotMatch(json.error, /SQLITE_|\bat .*\.js|SELECT |INSERT |stack/i)
  }
  return { status: response.status, json, cookie: response.headers.get('set-cookie')?.split(';')[0] }
}

before(async () => {
  initialize(db)
  accounts = await createDemoAccounts(db)
  seedCatalog(db)
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port + '/api'
  async function login(fields) {
    const result = await request('/auth/login', 'POST', fields)
    assert.equal(result.status, 200)
    return { cookie: result.cookie, id: result.json.user.id, role: result.json.user.role }
  }
  buyer = await login(accounts[0])
  second = await login(accounts[1])
  seller = await login(accounts[2])
  other = await login(accounts[3])
  first = db.prepare('SELECT id FROM products WHERE seller_id = ? AND stock > 1').get(seller.id).id
  next = db.prepare('SELECT id FROM products WHERE seller_id = ? AND stock > 1').get(other.id).id
})

after(() => {
  server?.close()
  app.locals.sessions.close()
  db.close()
})

async function cart(user = buyer) {
  const result = await request('/cart', 'GET', {}, user.cookie)
  assert.equal(result.status, 200)
  return result.json
}

async function change(id, quantity, user = buyer) {
  const { version } = await cart(user)
  return request('/cart/' + id, 'PUT', { version, quantity }, user.cookie)
}

const product = id => db.prepare('SELECT * FROM products WHERE id = ?').get(id)
const address = 'Rua Fictícia, 1, Vila Exemplo'
const purchase = (version, user = buyer, fields = {}) =>
  request('/orders', 'POST', { version, shippingAddress: address, ...fields }, user.cookie)
const history = (user, suffix = '') =>
  request((user.role === 'seller' ? '/seller' : '') + '/orders' + suffix, 'GET', {}, user.cookie)

beforeEach(async () => {
  db.exec('SAVEPOINT example')
  for (const user of [buyer, second]) {
    const { version } = await cart(user)
    assert.equal((await request('/cart', 'DELETE', { version }, user.cookie)).status, 200)
  }
})
afterEach(() => {
  if (db.inTransaction) db.exec('ROLLBACK TO example; RELEASE example')
})

test('adicionar, reler, alterar quantidade e recalcular subtotal', async () => {
  const { price_cents: price } = product(first)
  const added = await change(first, 1)
  assert.equal(added.status, 200)
  assert.deepEqual(await cart(), added.json)
  const edited = await change(first, 2)
  assert.equal(edited.json.items.length, 1)
  assert.equal(edited.json.items[0].subtotalCents, 2 * price)
  assert.equal(edited.json.totalCents, 2 * price)
})

test('remover uma linha e limpar todas', async () => {
  await change(first, 1)
  const { version } = (await change(next, 1)).json
  const rest = await request('/cart/' + first, 'DELETE', { version }, buyer.cookie)
  assert.deepEqual(rest.json.items.map(i => i.productId), [next])
  const empty = await request('/cart', 'DELETE', { version: rest.json.version }, buyer.cookie)
  assert.deepEqual(empty.json.items, [])
  assert.equal(empty.json.totalCents, 0)
})

test('carrinhos de compradores distintos e versões antigas são isolados', async () => {
  const previous = await cart()
  const { version } = (await change(first, 2)).json
  assert.deepEqual((await cart(second)).items, [])
  assert.equal((await purchase(version, second)).status, 409)
  assert.equal((await request('/cart', 'DELETE', { version: previous.version }, buyer.cookie)).status, 409)
  assert.equal((await cart()).items[0].quantity, 2)
})

test('fim de sessão invalida o carrinho mesmo após nova autenticação', async () => {
  const login = () => request('/auth/login', 'POST', accounts[1])
  const initial = await login()
  await change(first, 1, initial)
  assert.equal((await request('/auth/logout', 'POST', {}, initial.cookie)).status, 200)
  assert.equal((await request('/cart', 'GET', {}, initial.cookie)).status, 401)
  assert.deepEqual((await cart(await login())).items, [])
})

test('visitante e vendedor não podem comprar nem aceder ao carrinho', async () => {
  for (const [cookie, status] of [['', 401], [seller.cookie, 403]]) {
    for (const [path, method] of [['/cart', 'GET'], ['/cart/1', 'PUT'], ['/orders', 'POST'], ['/orders', 'GET']]) {
      assert.equal((await request(path, method, {}, cookie)).status, status)
    }
  }
  assert.equal((await request('/seller/orders', 'GET', {}, buyer.cookie)).status, 403)
})

test('carrinho vazio e moradas em falta, inválidas ou excessivas', async () => {
  assert.equal((await purchase((await cart()).version)).status, 400)
  const { version } = (await change(first, 1)).json
  for (const shippingAddress of [undefined, 1, [], null, '  ', 'a\0b', 'x'.repeat(201), ' '.repeat(200) + 'x', '\nRua', 'a\u2028b', '\ud800']) {
    assert.equal((await purchase(version, buyer, { shippingAddress })).status, 400)
  }
  assert.equal((await cart()).items.length, 1)
})

test('limites inteiros de quantidade e de identificador', async () => {
  for (const quantity of [0, -1, 1.5, '2', true, null, {}, 100, 1e30]) {
    assert.equal((await change(first, quantity)).status, 400)
  }
  assert.equal((await change('1.5', 1)).status, 400)
  assert.equal((await change('0', 1)).status, 400)
  assert.equal((await change(99999, 1)).status, 404)
  assert.equal((await change(first, product(first).stock + 1)).status, 409)
  assert.equal((await change(first, 1)).status, 200)
})

test('inexistente, inativo ou esgotado durante a sessão não permite checkout', async () => {
  for (const sql of ['UPDATE products SET is_active = 0', 'UPDATE products SET stock = 0', 'DELETE FROM products']) {
    db.exec('SAVEPOINT unavailable')
    const { version } = (await change(first, 1)).json
    db.prepare(sql + ' WHERE id = ?').run(first)
    assert.equal((await purchase(version)).status, 409)
    assert.equal((await cart()).items[0].available, false)
    assert.notEqual((await change(first, 1)).status, 200)
    db.exec('ROLLBACK TO unavailable; RELEASE unavailable')
  }
})

test('rejeita preço, total, vendedor, comprador, estado e linhas fornecidos', async () => {
  const { version } = (await change(first, 1)).json
  for (const field of ['unit_price_cents', 'priceCents', 'total_cents', 'buyer_id', 'seller_id', 'status', 'items', 'quantity']) {
    assert.equal((await purchase(version, buyer, { [field]: 1 })).status, 400)
    assert.equal((await request('/cart/' + first, 'PUT', { version, quantity: 1, [field]: 0 }, buyer.cookie)).status, 400)
  }
  assert.equal((await request('/orders?buyer_id=2', 'GET', {}, buyer.cookie)).status, 400)
})

test('alterações ao preço requerem nova confirmação, com limites em cêntimos', async () => {
  const { version } = (await change(first, 1)).json
  db.prepare('UPDATE products SET price_cents = 999999999, stock = 99 WHERE id = ?').run(first)
  assert.equal((await purchase(version)).status, 409)
  const result = await change(first, 99)
  assert.notEqual(result.json.version, version)
  assert.equal((await purchase(result.json.version)).json.order.totalCents, 98999999901)
})

test('vários vendedores, stock e isolamento dos dois históricos', async () => {
  const a = product(first)
  const b = product(next)
  await change(first, 2)
  const { version } = (await change(next, 1)).json
  const result = await purchase(version)
  assert.equal(result.status, 201)
  const { id, totalCents } = result.json.order
  assert.equal(totalCents, 2 * a.price_cents + b.price_cents)
  assert.equal(product(first).stock, a.stock - 2)
  assert.equal(product(next).stock, b.stock - 1)
  assert.deepEqual((await cart()).items, [])
  assert.equal((await history(buyer)).json.orders.length, 1)
  assert.deepEqual((await history(second)).json.orders, [])
  assert.equal((await history(second, '/' + id)).status, 404)
  const { order } = (await history(buyer, '/' + id)).json
  assert.equal(order.shippingAddress, address)
  assert.equal(order.status, 'pending')
  assert.ok(order.createdAt)
  assert.equal(order.items.length, 2)
  assert.equal(order.items[0].subtotalCents, 2 * a.price_cents)
  for (const [user, row, quantity] of [[seller, a, 2], [other, b, 1]]) {
    const list = (await history(user)).json.orders
    assert.deepEqual(list, [{ id, status: order.status, createdAt: order.createdAt, totalCents: quantity * row.price_cents }])
    const detail = (await history(user, '/' + id)).json.order
    assert.deepEqual(detail, { ...list[0], items: order.items.filter(item => item.productId === row.id) })
    assert.equal(detail.items.length, 1)
  }
})

test('vendedor alheio não vê encomenda nem pode alterar o estado', async () => {
  const { id } = (await purchase((await change(first, 1)).json.version)).json.order
  assert.deepEqual((await history(other)).json.orders, [])
  assert.equal((await history(other, '/' + id)).status, 404)
  for (const [cookie, path] of [[seller.cookie, '/seller/orders/'], [buyer.cookie, '/orders/']]) {
    assert.equal((await request(path + id, 'PATCH', { status: 'delivered' }, cookie)).status, 404)
  }
  assert.equal((await history(buyer, '/' + id)).json.order.status, 'pending')
})

test('o histórico resiste à edição, desativação e tentativa de eliminação', async () => {
  const { id } = (await purchase((await change(first, 1)).json.version)).json.order
  const snapshot = await history(buyer, '/' + id)
  const path = '/products/' + first
  assert.equal((await request(path, 'PATCH', { name: 'Outro nome', price: '0,01' }, seller.cookie)).status, 200)
  assert.equal((await request(path, 'DELETE', {}, seller.cookie)).json.action, 'deactivated')
  assert.deepEqual((await history(buyer, '/' + id)).json, snapshot.json)
  assert.throws(() => db.prepare('DELETE FROM order_items WHERE order_id = ?').run(id), /histórica/)
  assert.throws(() => db.prepare('UPDATE order_items SET quantity = 9 WHERE order_id = ?').run(id), /histórica/)
})

test('a falha no segundo desconto reverte o primeiro e mantém o carrinho', async () => {
  await change(first, 1)
  const { version } = (await change(next, 2)).json
  db.prepare('UPDATE products SET stock = 1 WHERE id = ?').run(next)
  const before = product(first)
  assert.equal((await purchase(version)).status, 409)
  assert.deepEqual(product(first), before)
  assert.equal(product(next).stock, 1)
  assert.deepEqual((await history(buyer)).json.orders, [])
  assert.equal((await cart()).items.length, 2)
})

test('falha na segunda linha reverte stock, cabeçalho e primeira linha', async () => {
  await change(first, 1)
  const { version } = (await change(next, 1)).json
  const before = [product(first), product(next)]
  db.exec(`CREATE TEMP TRIGGER fail_second BEFORE INSERT ON order_items
    WHEN EXISTS (SELECT 1 FROM order_items WHERE order_id = NEW.order_id)
    BEGIN SELECT RAISE(ABORT, 'Falha de ensaio'); END`)
  assert.equal((await purchase(version)).status, 500)
  assert.deepEqual([product(first), product(next)], before)
  assert.equal(db.prepare('SELECT count(*) FROM orders').pluck().get(), 0)
  assert.equal(db.prepare('SELECT count(*) FROM order_items').pluck().get(), 0)
  assert.equal((await cart()).items.length, 2)
})

test('escritas protegidas contra CSRF e origens diferentes', async () => {
  const { version } = (await change(first, 1)).json
  for (const headers of [{ Origin: '' }, { Origin: 'https://example.invalid' }, { 'X-PW-Request': '' }]) {
    for (const [path, method] of [['/cart/' + first, 'PUT'], ['/cart', 'DELETE'], ['/orders', 'POST']]) {
      assert.equal((await request(path, method, {}, buyer.cookie, headers)).status, 403)
    }
  }
  assert.equal((await cart()).version, version)
})

test('repetição simultânea e reenvio devolvem a mesma confirmação', async () => {
  const { version } = (await change(first, 1)).json
  const before = product(first).stock
  const results = await Promise.all([purchase(version), purchase(version)])
  assert.equal(product(first).stock, before - 1)
  assert.deepEqual(results.map(r => r.status).sort(), [200, 201])
  assert.deepEqual(results[0].json, results[1].json)
  assert.equal((await purchase(version, buyer, { shippingAddress: 'Outra rua fictícia' })).status, 409)
  assert.equal((await history(buyer)).json.orders.length, 1)
  assert.equal((await purchase(version, second)).status, 409)
})

test('mudança do artigo com o mesmo preço exige nova seleção', async () => {
  const { version } = (await change(first, 1)).json
  db.prepare('UPDATE products SET name = ? WHERE id = ?').run('Artigo fictício diferente', first)
  assert.equal((await purchase(version)).status, 409)
  const updated = await cart()
  assert.equal(updated.items[0].available, false)
  assert.equal(updated.items[0].priceCents, null)
  assert.equal((await purchase(updated.version)).status, 409)
})

test('versão antiga, edição após confirmação e identificadores inválidos', async () => {
  const { version } = (await change(first, 1)).json
  const result = await purchase(version)
  const fresh = await change(next, 2)
  assert.deepEqual((await purchase(version)).json, result.json)
  assert.deepEqual(await cart(), fresh.json)
  assert.equal((await history(buyer, '/0')).status, 400)
  assert.equal((await history(buyer, '/1.5')).status, 400)
  assert.equal((await history(buyer, '/9999')).status, 404)
})

test('bloqueio real por outra ligação devolve 503 e permite confirmação manual posterior', async t => {
  // Apenas uma cópia efémera dos dados fictícios da memória, nunca a base do projeto.
  const dir = mkdtempSync(join(tmpdir(), 'pw-orders-'))
  const file = join(dir, 'test.sqlite')
  writeFileSync(file, db.serialize(), { flag: 'wx' })
  const local = openDatabase(file)
  const writer = openDatabase(file)
  const instance = createApp({ db: local, origin, secure: false, secret: randomBytes(32) })
  const api = instance.listen(0, '127.0.0.1')
  t.after(() => {
    api.close()
    instance.locals.sessions.close()
    writer.close()
    local.close()
    unlinkSync(file)
    rmdirSync(dir)
  })
  await once(api, 'listening')
  local.pragma('busy_timeout = 20')
  const url = 'http://127.0.0.1:' + api.address().port + '/api'
  const login = await request('/auth/login', 'POST', accounts[0], '', {}, url)
  const send = (path, method, fields) => request(path, method, fields, login.cookie, {}, url)
  const cart = await send('/cart', 'GET')
  const line = await send('/cart/' + first, 'PUT', { version: cart.json.version, quantity: 1 })
  const fields = { version: line.json.version, shippingAddress: address }
  writer.exec('BEGIN IMMEDIATE')
  assert.equal((await send('/orders', 'POST', fields)).status, 503)
  assert.equal(writer.prepare('SELECT count(*) FROM orders').pluck().get(), 0)
  assert.equal(writer.prepare('SELECT stock FROM products WHERE id = ?').pluck().get(first), product(first).stock)
  writer.exec('ROLLBACK')
  assert.equal((await send('/orders', 'POST', fields)).status, 201)
  assert.equal(local.prepare('SELECT count(*) FROM orders').pluck().get(), 1)
})

test('alterações concorrentes da mesma versão não se sobrepõem', async () => {
  const { version } = await cart()
  const responses = await Promise.all([first, next].map(id =>
    request('/cart/' + id, 'PUT', { version, quantity: 1 }, buyer.cookie)))
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409])
  const latest = await cart()
  assert.equal(latest.items.length, 1)
  assert.deepEqual(latest, responses.find(r => r.status === 200).json)
})

test('versão editada e repetição tardia não permitem duplicar encomendas', async () => {
  const { version } = (await change(first, 1)).json
  const another = (await change(next, 1)).json
  assert.equal((await purchase(version)).status, 409)
  assert.equal((await purchase(another.version)).status, 201)
  const fresh = await change(first, 1)
  assert.equal((await purchase(fresh.json.version)).status, 201)
  assert.equal((await purchase(another.version)).status, 409)
  assert.equal((await history(buyer)).json.orders.length, 2)
})

test('o aviso de preço sobrevive à releitura, à navegação e à edição da quantidade', async () => {
  const initial = (await change(first, 1)).json
  const old = product(first).price_cents
  db.prepare('UPDATE products SET price_cents = ? WHERE id = ?').run(old + 1, first)
  const updated = await cart()
  assert.notEqual(updated.version, initial.version)
  assert.equal(updated.items[0].previousPriceCents, old)
  assert.equal(updated.items[0].priceCents, old + 1)
  assert.deepEqual(await cart(), updated)
  assert.equal((await purchase(initial.version)).status, 409)
  const edited = (await change(first, 2)).json
  assert.equal(edited.items[0].previousPriceCents, old)
  assert.equal((await purchase(edited.version)).json.order.totalCents, 2 * (old + 1))
})

test('limite de 50 produtos, 99 unidades e total máximo exato em cêntimos', async () => {
  const insert = db.prepare(`
    INSERT INTO products (seller_id, category_id, name, description, stock, price_cents)
    SELECT seller_id, category_id, ?, description, 99, 999999999 FROM products WHERE id = ?
  `)
  let result
  for (let i = 1; i <= 51; i++) {
    const id = insert.run('Exemplo fictício ' + i, first).lastInsertRowid
    const response = await change(id, 99)
    if (i <= 50) {
      assert.equal(response.status, 200)
      result = response.json
    } else assert.equal(response.status, 400)
  }
  assert.equal(result.items.length, 50)
  assert.equal(result.totalCents, 4949999995050)
  assert.ok(Number.isSafeInteger(result.totalCents))
  assert.equal((await purchase(result.version)).json.order.totalCents, result.totalCents)
})

test('preço acima do teto no SQLite é recusado antes de multiplicar ou descontar', async () => {
  const stock = product(first).stock
  const { version } = (await change(first, 1)).json
  db.prepare('UPDATE products SET price_cents = 1000000000 WHERE id = ?').run(first)
  assert.equal((await purchase(version)).status, 409)
  assert.equal(product(first).stock, stock)
  const unavailable = await cart()
  assert.equal(unavailable.items[0].available, false)
  assert.equal((await request('/cart/' + first, 'DELETE', { version: unavailable.version }, buyer.cookie)).status, 200)
  assert.equal((await history(buyer)).json.orders.length, 0)
})

test('a última confirmação não pode ser recuperada por outra sessão da mesma conta', async () => {
  const login = await request('/auth/login', 'POST', accounts[0])
  assert.equal(login.status, 200)
  const isolated = { cookie: login.cookie }
  const { version } = (await change(first, 1)).json
  const initialStock = product(first).stock
  assert.equal((await purchase(version)).status, 201)
  assert.equal((await purchase(version, isolated)).status, 409)
  await change(next, 2)
  const edited = await cart()
  assert.equal((await purchase(version)).status, 200)
  assert.deepEqual(await cart(), edited)
  assert.equal(product(first).stock, initialStock - 1)
  assert.equal((await history(buyer)).json.orders.length, 1)
})

test('a limpeza periódica descarta a sessão com carrinho expirado', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  let time = 0
  const isolated = createApp({ db, origin, secure: false, secret: randomBytes(32), now: () => time })
  const api = isolated.listen(0, '127.0.0.1')
  t.after(() => {
    api.close()
    isolated.locals.sessions.close()
  })
  await once(api, 'listening')
  const url = 'http://127.0.0.1:' + api.address().port + '/api'
  const { cookie } = await request('/auth/login', 'POST', accounts[0], '', {}, url)
  const read = () => request('/cart', 'GET', {}, cookie, {}, url)
  const { version } = (await read()).json
  const added = await request('/cart/' + first, 'PUT', { version, quantity: 1 }, cookie, {}, url)
  assert.equal(added.status, 200)
  assert.equal(isolated.locals.sessions.size, 1)
  time = 3600000
  t.mock.timers.tick(60000)
  assert.equal(isolated.locals.sessions.size, 0)
  assert.equal((await read()).status, 401)
  const body = { version: added.json.version, shippingAddress: address }
  assert.equal((await request('/orders', 'POST', body, cookie, {}, url)).status, 401)
})

test('Concorrência: dois compradores disputam a última unidade', async () => {
  // Usar um BEGIN IMMEDIATE de topo em cada pedido, sem o savepoint do ensaio.
  db.exec('RELEASE example')
  db.prepare('UPDATE products SET stock = 1 WHERE id = ?').run(first)
  const a = await change(first, 1)
  const b = await change(first, 1, second)
  const results = await Promise.all([purchase(a.json.version), purchase(b.json.version, second)])
  assert.deepEqual(results.map(r => r.status).sort(), [201, 409])
  assert.equal(product(first).stock, 0)
  assert.equal(db.prepare('SELECT count(*) FROM orders').pluck().get(), 1)
  assert.equal(db.prepare('SELECT count(*) FROM order_items').pluck().get(), 1)
  assert.deepEqual(db.pragma('foreign_key_check'), [])
  assert.equal(db.pragma('integrity_check', { simple: true }), 'ok')
  assert.equal((await request('/health')).status, 200)
})
