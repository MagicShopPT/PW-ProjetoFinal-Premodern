import test, { before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../app.js'
import { initialize } from '../db/init.js'
import { openDatabase } from '../db/connection.js'
import { createDemoAccounts } from '../db/demo.js'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { seedCatalog } from '../db/catalog.js'
import { toCents } from '../services/productValidation.js'

const origin = 'http://127.0.0.1:5173'
const db = openDatabase(':memory:')
const app = createApp({ db, origin, secure: false, secret: randomBytes(32) })
let server, base, seller, buyer, other, category, own, foreign

async function request(path, method = 'GET', body = {}, cookie = '', headers = {}) {
  const response = await fetch(base + path, {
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
  const accounts = await createDemoAccounts(db)
  seedCatalog(db)
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port + '/api'
  async function login(fields) {
    const result = await request('/auth/login', 'POST', fields)
    assert.equal(result.status, 200)
    return { cookie: result.cookie, id: result.json.user.id }
  }
  buyer = await login(accounts[0])
  seller = await login(accounts[2])
  other = await login(accounts[3])
  const first = db.prepare('SELECT * FROM products WHERE seller_id = ? ORDER BY id').get(seller.id)
  own = first.id
  category = first.category_id
  foreign = db.prepare('SELECT id FROM products WHERE seller_id = ?').get(other.id).id
})

after(() => {
  server?.close()
  app.locals.sessions.close()
  db.close()
})

// Cada cenário parte do mesmo conjunto de dados e não depende dos anteriores.
beforeEach(() => db.exec('SAVEPOINT example'))
afterEach(() => db.exec('ROLLBACK TO example; RELEASE example'))

const fields = () => ({
  name: 'Pendão da Guarda', description: 'Bandeira fictícia da comunidade', price: '12,05',
  categoryId: category, stock: 7, imagePath: 'pin',
})
const create = (body, cookie = seller.cookie) => request('/products', 'POST', body, cookie)
const change = (id, body, cookie = seller.cookie) => request('/products/' + id, 'PATCH', body, cookie)
const remove = id => request('/products/' + id, 'DELETE', {}, seller.cookie)
const listing = async (query = '') => (await request('/products' + query)).json

test('criação com preço exato e vendedor obtido pela sessão', async () => {
  const { status, json } = await create(fields())
  assert.equal(status, 201)
  assert.equal(json.product.priceCents, 1205)
  assert.equal(db.prepare('SELECT seller_id FROM products WHERE id = ?').get(json.product.id).seller_id, seller.id)
  assert.equal((await request('/products/' + json.product.id)).json.product.name, fields().name)
})

test('apenas um vendedor autenticado tem acesso à gestão e às escritas', async () => {
  for (const [cookie, status] of [['', 401], [buyer.cookie, 403]]) {
    assert.equal((await create(fields(), cookie)).status, status)
    assert.equal((await change(own, { stock: 4 }, cookie)).status, status)
    assert.equal((await request('/products/' + own, 'DELETE', {}, cookie)).status, status)
    assert.equal((await request('/seller/products', 'GET', {}, cookie)).status, status)
  }
})

test('não é possível escolher ou alterar o vendedor nem o preço em cêntimos', async () => {
  for (const field of ['seller_id', 'sellerId', 'priceCents', 'price_cents', 'id', 'role']) {
    assert.equal((await create({ ...fields(), [field]: other.id })).status, 400)
    assert.equal((await change(own, { [field]: other.id })).status, 400)
  }
})

test('edição parcial de um produto próprio e consulta privada', async () => {
  const edited = await change(own, { price: '0.29', stock: 0, name: "D'Ouro" })
  assert.equal(edited.status, 200)
  assert.equal(edited.json.product.priceCents, 29)
  assert.equal(edited.json.product.available, false)
  const detail = await request('/seller/products/' + own, 'GET', {}, seller.cookie)
  assert.equal(detail.json.product.name, "D'Ouro")
  assert.equal(detail.json.product.categoryId, category)
})

test('outro vendedor não pode ler em privado, editar, desativar ou eliminar', async () => {
  const original = db.serialize()
  assert.equal((await change(foreign, { name: 'Outro' })).status, 404)
  assert.equal((await change(foreign, { isActive: false })).status, 404)
  assert.equal((await remove(foreign)).status, 404)
  assert.equal((await request('/seller/products/' + foreign, 'GET', {}, seller.cookie)).status, 404)
  assert.ok(original.equals(db.serialize()))
})

test('centésimos exatos, sem expoentes, negativos nem arredondamento implícito', async () => {
  assert.equal(toCents('19.9'), 1990)
  assert.equal(toCents('0,01'), 1)
  assert.equal(toCents('15'), 1500)
  assert.equal(toCents('0'), 0)
  for (const price of ['-1', '1e2', '1,002', '0.009', '1.2.3', '', '10000000', 1.99, null, []]) {
    assert.equal((await create({ ...fields(), price })).status, 400)
  }
})

test('preço máximo preservado em SQLite e valores excessivos rejeitados sem alteração', async () => {
  const result = await create({ ...fields(), price: '9999999,99' })
  assert.equal(result.status, 201)
  const { id, priceCents } = result.json.product
  assert.ok(Number.isSafeInteger(priceCents))
  assert.equal(priceCents, 999999999)
  for (const price of ['10000000,00', '9999999,999', '9'.repeat(1000)]) {
    assert.equal((await change(id, { price })).status, 400)
  }
  assert.equal(db.prepare('SELECT price_cents FROM products WHERE id = ?').pluck().get(id), priceCents)
  assert.equal((await change(id, { price: '0,00' })).json.product.priceCents, 0)
})

test('stock e categoria validados em ambas as operações', async () => {
  for (const invalid of [{ stock: -1 }, { stock: 0.1 }, { stock: '3' }, { categoryId: 9999 },
    { categoryId: null }, { name: ' ' }, { description: '' }, { name: 'n'.repeat(121) }]) {
    assert.equal((await create({ ...fields(), ...invalid })).status, 400)
    assert.equal((await change(own, invalid)).status, 400)
  }
})

test('referência local opcional e recusa de imagens externas ou caminhos relativos', async () => {
  for (const imagePath of ['../db/a.sqlite', 'https://example.invalid/a.png', 'javascript:alert(1)', 'data:text/plain,x', '/a.png']) {
    assert.equal((await create({ ...fields(), imagePath })).status, 400)
  }
  assert.equal((await change(own, { imagePath: null })).json.product.imagePath, null)
})

test('as categorias são públicas e o segundo seed preserva o catálogo', async () => {
  const { categories } = (await request('/categories')).json
  assert.ok(categories.some(row => row.id === category))
  seedCatalog(db)
  assert.equal((await listing()).total, 9)
})

test('desativar e reativar sem revelar produtos ocultos por pesquisa ou categoria', async () => {
  const { product } = (await create(fields())).json
  assert.equal((await change(product.id, { isActive: false })).status, 200)
  assert.equal((await request('/products/' + product.id)).status, 404)
  const query = '?search=Guarda&category=' + category
  assert.equal((await listing(query)).total, 0)
  const mine = (await request('/seller/products', 'GET', {}, seller.cookie)).json.products
  assert.ok(mine.some(p => p.id === product.id && !p.isActive))
  assert.ok(!mine.some(p => p.id === foreign))
  await change(product.id, { isActive: true })
  assert.equal((await listing(query)).total, 1)
})

test('pesquisa pelo nome sem distinção de capitalização ASCII', async () => {
  await change(own, { name: 'Merchandising do Castelo Branco' })
  const { products } = await listing('?search=cAsTeLo%20bRaNcO')
  assert.deepEqual(products.map(p => p.id), [own])
})

test('pesquisa na descrição com percentagem, sublinhado e escape literais', async () => {
  await change(own, { description: 'Teste! 50%_extra' })
  for (const term of ['Teste!', '%', '_', '50%_extra']) {
    const result = await listing('?search=' + encodeURIComponent(term))
    assert.deepEqual(result.products.map(p => p.id), [own])
  }
})

test('categoria e pesquisa são aplicadas em conjunto', async () => {
  const list = await listing('?category=' + category)
  assert.ok(list.total > 0 && list.total < 9)
  assert.ok(list.products.every(p => p.categoryId === category))
  assert.equal((await listing('?category=' + category + '&search=inexistente')).total, 0)
})

for (const sort of ['price_asc', 'price_desc', 'name', 'recent']) {
  test('ordenação estável: ' + sort, async () => {
    const { products } = await listing('?limit=20&sort=' + sort)
    assert.equal(products.length, 9)
    const keys = products.map(p => {
      if (sort === 'name') return p.name.toLowerCase()
      if (sort === 'recent') return -p.id
      return sort === 'price_asc' ? p.priceCents : -p.priceCents
    })
    for (let i = 1; i < keys.length; i++) {
      assert.ok(keys[i] >= keys[i - 1])
      if (keys[i] === keys[i - 1]) assert.ok(products[i].id > products[i - 1].id)
    }
  })
}

test('limite, salto e contagem usam o mesmo filtro em páginas distintas', async () => {
  const all = await listing('?limit=20&sort=price_asc')
  const page = await listing('?limit=4&page=2&sort=price_asc')
  assert.equal(page.page, 2)
  assert.equal(page.limit, 4)
  assert.equal(page.total, 9)
  assert.equal(page.totalPages, 3)
  assert.deepEqual(page.products, all.products.slice(4, 8))
  assert.deepEqual((await listing('?page=12')).products, [])
})

test('recusa páginas, limites ou parâmetros repetidos inválidos', async () => {
  for (const query of ['page=0', 'page=1.5', 'limit=49', 'limit=-1', 'page=100001', 'page=1&page=2', 'limit=1e2']) {
    assert.equal((await request('/products?' + query)).status, 400)
  }
})

test('detalhe público sem contactos nem credenciais e com estado de disponibilidade', async () => {
  const { product } = (await request('/products/' + own)).json
  assert.ok(product.sellerName)
  assert.equal(product.available, product.stock > 0)
  assert.deepEqual(Object.keys(product).sort(), [
    'available', 'category', 'categoryId', 'description', 'id', 'imagePath', 'name', 'priceCents', 'sellerName', 'stock',
  ])
  const empty = (await listing('?limit=20')).products.find(p => p.stock === 0)
  assert.equal(empty.available, false)
})

test('ids inválidos e produtos inexistentes são distinguidos', async () => {
  for (const value of ['abc', '0', '-1', '1.1', '1%20OR%201=1', '9007199254740992']) {
    assert.equal((await request('/products/' + value)).status, 400)
  }
  assert.equal((await request('/products/99999')).status, 404)
})

test('DELETE com histórico desativa, conserva a linha e impede a eliminação física', async () => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(own)
  const orderId = db.prepare(`
    INSERT INTO orders (buyer_id, shipping_address, total_cents) VALUES (?, ?, ?)
  `).run(buyer.id, 'Morada fictícia', product.price_cents).lastInsertRowid
  db.prepare(`
    INSERT INTO order_items (order_id, product_id, seller_id, product_name, quantity, unit_price_cents)
    SELECT ?, id, seller_id, name, 1, price_cents FROM products WHERE id = ?
  `).run(orderId, own)
  const history = () => db.prepare('SELECT * FROM order_items WHERE order_id = ?').all(orderId)
  const before = history()
  assert.equal((await remove(own)).json.action, 'deactivated')
  assert.equal((await request('/products/' + own)).status, 404)
  const privateView = await request('/seller/products/' + own, 'GET', {}, seller.cookie)
  assert.equal(privateView.json.product.hasHistory, true)
  assert.equal(privateView.json.product.isActive, false)
  assert.throws(() => db.prepare('DELETE FROM products WHERE id = ?').run(own), /FOREIGN KEY/)
  assert.equal((await remove(own)).json.action, 'deactivated')
  assert.deepEqual(history(), before)
  assert.deepEqual(db.pragma('foreign_key_check'), [])
  assert.equal(db.pragma('integrity_check', { simple: true }), 'ok')
})

test('dois pedidos DELETE simultâneos só eliminam o artigo uma vez', async () => {
  const results = await Promise.all([remove(own), remove(own)])
  assert.deepEqual(results.map(result => result.status).sort(), [200, 404])
  assert.equal(results.find(result => result.status === 200).json.action, 'deleted')
  assert.equal((await request('/products/' + own)).status, 404)
  assert.equal((await request('/products/' + foreign)).status, 200)
  assert.deepEqual(db.pragma('foreign_key_check'), [])
})

test('eliminação física segura de produto sem encomendas', async () => {
  assert.equal((await remove(own)).json.action, 'deleted')
  assert.equal(db.prepare('SELECT count(*) FROM products WHERE id = ?').pluck().get(own), 0)
})

test('pesquisa literal e ordenação fechada rejeitam injeção', async () => {
  assert.equal((await listing('?search=' + encodeURIComponent("' OR 1=1 --"))).total, 0)
  for (const query of ['sort=constructor', 'sort=name%3BDROP%20TABLE%20products', 'category=1%20OR%201=1']) {
    assert.equal((await request('/products?' + query)).status, 400)
  }
  assert.equal((await listing()).total, 9)
})

test('escritas exigem origem e cabeçalho CSRF', async () => {
  for (const [route, method] of [['/products', 'POST'], ['/products/' + own, 'PATCH'], ['/products/' + own, 'DELETE']]) {
    for (const headers of [{ Origin: 'https://example.invalid' }, { Origin: '' }, { 'X-PW-Request': '' }]) {
      assert.equal((await request(route, method, fields(), seller.cookie, headers)).status, 403)
    }
  }
})

test('a rota de saúde mantém o contrato anterior', async () => {
  const result = await request('/health')
  assert.equal(result.status, 200)
  assert.deepEqual(result.json, { status: 'ok', service: 'premodern-api' })
})
