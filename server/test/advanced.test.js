import { crc32 } from 'node:zlib'
import { request as httpRequest } from 'node:http'
import { encodeImage, saveImage, removeUnused } from '../services/productImages.js'
import test, { before, after, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createApp } from '../app.js'
import { initialize } from '../db/init.js'
import { openDatabase } from '../db/connection.js'
import { createDemoAccounts } from '../db/demo.js'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, rmSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { seedCatalog } from '../db/catalog.js'

const origin = 'http://127.0.0.1:5173'
const db = openDatabase(':memory:')
const uploadDir = mkdtempSync(join(tmpdir(), 'pw-advanced-'))
const app = createApp({ db, uploadDir, origin, secure: false, secret: randomBytes(32) })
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
  rmSync(uploadDir, { recursive: true, force: true })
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

const reviews = () => '/products/' + first + '/reviews'
const list = async () => (await request(reviews())).json
const mine = (body, user = buyer, method = 'PUT') =>
  request(reviews() + '/me', method, body, user.cookie)
const fav = (id = first, method = 'PUT', user = buyer, body = {}) =>
  request('/favorites/' + id, method, body, user.cookie)
const saved = async (user = buyer) =>
  (await request('/favorites', 'GET', {}, user.cookie)).json.products
const status = (id, status, user = seller) =>
  request('/seller/orders/' + id + '/status', 'PATCH', { status }, user.cookie)
const detail = async (id, user = seller) =>
  (await request((user.role === 'seller' ? '/seller' : '') + '/orders/' + id, 'GET', {}, user.cookie)).json
const product = id => db.prepare('SELECT * FROM products WHERE id = ?').get(id)

async function purchase(ids = [first], user = buyer) {
  let line
  for (const id of ids) {
    line = await change(id, 1, user)
    assert.equal(line.status, 200)
  }
  const result = await request('/orders', 'POST', {
    version: line.json.version, shippingAddress: 'Rua Fictícia, Vila Exemplo',
  }, user.cookie)
  assert.equal(result.status, 201)
  return result.json.order.id
}

beforeEach(async () => {
  db.exec('SAVEPOINT example')
  for (const user of [buyer, second]) {
    const { version } = await cart(user)
    assert.equal((await request('/cart', 'DELETE', { version }, user.cookie)).status, 200)
  }
})

afterEach(() => {
  db.exec('ROLLBACK TO example; RELEASE example')
})

test('avaliação pública de compra verificada: data, texto e identificação mínima', async () => {
  assert.deepEqual(await list(), { reviews: [], count: 0, average: null })
  await purchase()
  assert.equal((await mine({ rating: 5, comment: '  Muito bom.  ' })).status, 200)
  const { reviews, count, average } = await list()
  assert.equal(count, 1)
  assert.equal(average, 5)
  assert.deepEqual(Object.keys(reviews[0]).sort(), ['author', 'comment', 'createdAt', 'rating'])
  assert.equal(reviews[0].comment, 'Muito bom.')
  assert.ok(reviews[0].createdAt)
  assert.doesNotMatch(reviews[0].author, /@/)
})

test('estrelas inteiras entre 1 e 5 e comentário de texto simples', async () => {
  await purchase()
  for (const rating of [0, 6, 1.5, '5', true, null, [], {}]) assert.equal((await mine({ rating })).status, 400)
  for (const comment of ['x'.repeat(601), 'abc\0', '<script>exemplo</script>', null, ['texto']]) {
    assert.equal((await mine({ rating: 1, comment })).status, 400)
  }
  assert.equal((await mine({ rating: 1, comment: 'a'.repeat(600) })).status, 200)
})

test('identidade e produto da avaliação são fixados pelo servidor', async () => {
  await purchase()
  for (const key of ['buyer_id', 'user_id', 'product_id', 'productId', 'id', 'sellerId']) {
    assert.equal((await mine({ rating: 4, [key]: 1 })).status, 400)
  }
})

test('avaliações exigem compra desse produto, perfil de comprador e sessão', async () => {
  await purchase([next])
  assert.equal((await mine({ rating: 2 })).status, 403)
  assert.equal((await mine({ rating: 2 }, seller)).status, 403)
  assert.equal((await mine({ rating: 2 }, { cookie: '' })).status, 401)
  assert.equal((await mine({}, buyer, 'GET')).json.eligible, false)
  assert.equal((await request('/products/0/reviews')).status, 400)
  assert.equal((await request('/products/999999/reviews')).status, 404)
})

test('repetição de PUT não duplica. Média e contagem após edição e remoção', async () => {
  await purchase()
  await purchase([first], second)
  await mine({ rating: 2 })
  await mine({ rating: 5 }, second)
  await mine({ rating: 2 })
  assert.equal((await list()).average, 3.5)
  assert.equal((await list()).count, 2)
  await mine({ rating: 3, comment: 'Atualizado' })
  assert.equal((await list()).average, 4)
  assert.equal((await mine({}, buyer, 'GET')).json.review.comment, 'Atualizado')
  assert.equal((await mine({}, buyer, 'DELETE')).status, 200)
  assert.equal((await list()).average, 5)
  assert.equal((await list()).count, 1)
})

test('não é possível editar ou remover a avaliação de outro comprador', async () => {
  await purchase()
  await mine({ rating: 3 })
  assert.equal((await mine({ rating: 1 }, second)).status, 403)
  assert.equal((await mine({}, second, 'DELETE')).status, 404)
  assert.equal((await mine({}, second, 'GET')).json.review, null)
  assert.equal((await list()).average, 3)
})

test('cancelamento da única compra retira a elegibilidade e a avaliação pública', async () => {
  const id = await purchase()
  await mine({ rating: 5 })
  assert.equal((await status(id, 'cancelled')).status, 200)
  assert.equal((await mine({ rating: 1 })).status, 403)
  assert.equal((await list()).count, 0)
  assert.equal((await mine({}, buyer, 'DELETE')).status, 200)
})

test('compras repetidas conservam uma única avaliação enquanto existir uma válida', async () => {
  const id = await purchase()
  await purchase()
  await mine({ rating: 4 })
  assert.equal((await list()).count, 1)
  await status(id, 'cancelled')
  assert.equal((await list()).count, 1)
  db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run(first)
  assert.equal((await request(reviews())).status, 404)
  assert.equal((await mine({ rating: 4 })).status, 404)
})

test('favoritos: PUT e DELETE idempotentes, sem alterar stock nem carrinho', async () => {
  const stock = product(first).stock
  for (let n = 0; n < 2; n++) assert.equal((await fav()).status, 200)
  assert.equal((await saved()).length, 1)
  assert.equal((await saved())[0].id, first)
  assert.equal(product(first).stock, stock)
  assert.deepEqual((await cart()).items, [])
  for (let n = 0; n < 2; n++) assert.equal((await fav(first, 'DELETE')).status, 200)
  assert.deepEqual(await saved(), [])
})

test('favoritos privados por sessão e conta, sem escolha de titular', async () => {
  await fav()
  await fav(first, 'DELETE', second)
  assert.deepEqual(await saved(second), [])
  assert.equal((await saved()).length, 1)
  assert.equal((await fav(first, 'PUT', second, { user_id: buyer.id })).status, 400)
  assert.equal((await request('/favorites?user_id=1', 'GET', {}, second.cookie)).status, 400)
  assert.equal((await request('/favorites')).status, 401)
  assert.equal((await fav(first, 'PUT', seller)).status, 403)
})

test('favoritos persistem após sair e voltar a entrar e ao reabrir uma cópia temporária', async () => {
  const login = () => request('/auth/login', 'POST', accounts[0])
  const user = await login()
  await fav(first, 'PUT', user)
  assert.equal((await request('/auth/logout', 'POST', {}, user.cookie)).status, 200)
  assert.equal((await saved(await login()))[0].id, first)
  const copy = openDatabase(db.serialize())
  try {
    assert.equal(copy.prepare('SELECT product_id FROM favorites WHERE user_id = ?').pluck().get(buyer.id), first)
  } finally { copy.close() }
})

test('inexistentes, esgotados e desativados não expõem dados privados', async () => {
  assert.equal((await fav(999999)).status, 404)
  assert.equal((await fav('1.5')).status, 400)
  await fav()
  db.prepare('UPDATE products SET stock = 0 WHERE id = ?').run(first)
  assert.equal((await saved())[0].available, false)
  db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run(first)
  assert.deepEqual(await saved(), [{ id: first, unavailable: true }])
  assert.equal((await fav()).status, 404)
  assert.equal((await fav(first, 'DELETE')).status, 200)
})

test('vendedor único avança sem saltos nem regressões até ao estado terminal', async () => {
  const id = await purchase()
  const original = (await detail(id, buyer)).order
  assert.equal(original.status, 'pending')
  assert.equal((await status(id, 'shipped')).status, 409)
  assert.equal((await status(id, 'processing')).status, 200)
  assert.equal((await status(id, 'pending')).status, 409)
  assert.equal((await status(id, 'cancelled')).status, 409)
  assert.equal((await status(id, 'shipped')).status, 200)
  assert.equal((await status(id, 'delivered')).status, 200)
  assert.equal((await status(id, 'cancelled')).status, 409)
  assert.deepEqual((await detail(id)).transitions, [])
  assert.deepEqual((await detail(id, buyer)).order, { ...original, status: 'delivered' })
})

test('comprador, vendedor alheio, estado desconhecido e alteração de total recusados', async () => {
  const id = await purchase()
  assert.equal((await status(id, 'processing', buyer)).status, 403)
  assert.equal((await status(id, 'processing', other)).status, 404)
  assert.equal((await status(id, 'unknown')).status, 400)
  const path = '/seller/orders/' + id + '/status'
  assert.equal((await request(path, 'PATCH', { status: 'processing', total_cents: 0 }, seller.cookie)).status, 400)
  assert.equal((await detail(id, buyer)).order.status, 'pending')
})

test('encomenda partilhada não pode ser alterada unilateralmente por nenhum dos vendedores', async () => {
  const id = await purchase([first, next])
  for (const user of [seller, other]) {
    const info = await detail(id, user)
    assert.deepEqual(info.transitions, [])
    assert.equal(info.mixed, true)
    assert.equal(info.order.items.length, 1)
    assert.ok(!('shippingAddress' in info.order))
    assert.equal((await status(id, 'processing', user)).status, 403)
    assert.equal((await status(id, 'cancelled', user)).status, 403)
  }
  assert.equal((await detail(id, buyer)).order.status, 'pending')
})

test('dois cancelamentos simultâneos repõem uma única vez e preservam as linhas', async () => {
  const stock = product(first).stock
  const id = await purchase()
  const snapshot = (await detail(id, buyer)).order
  const results = await Promise.all([status(id, 'cancelled'), status(id, 'cancelled')])
  assert.deepEqual(results.map(r => r.status).sort(), [200, 409])
  assert.equal(product(first).stock, stock)
  assert.deepEqual((await detail(id, buyer)).order, { ...snapshot, status: 'cancelled' })
  assert.equal((await status(id, 'processing')).status, 409)
})

test('limite de stock reverte integralmente o cancelamento de vários artigos', async () => {
  const extra = db.prepare('SELECT id FROM products WHERE seller_id = ? AND id <> ? AND stock > 0').get(seller.id, first).id
  const id = await purchase([first, extra])
  const stock = product(first).stock
  db.prepare('UPDATE products SET stock = 1000000 WHERE id = ?').run(extra)
  assert.equal((await status(id, 'cancelled')).status, 409)
  assert.equal(product(first).stock, stock)
  assert.equal(product(extra).stock, 1000000)
  assert.equal((await detail(id, buyer)).order.status, 'pending')
})

test('as operações avançadas exigem cabeçalho e origem corretos', async () => {
  for (const [path, method, user] of [['/favorites/1', 'PUT', buyer], [reviews() + '/me', 'PUT', buyer],
    ['/seller/orders/1/status', 'PATCH', seller]]) {
    assert.equal((await request(path, method, {}, user.cookie, { Origin: '' })).status, 403)
    assert.equal((await request(path, method, {}, user.cookie, { 'X-PW-Request': '' })).status, 403)
  }
})

const encode = async (format, width = 32, height = 31) => {
  const factory = sharp({ create: { width, height, channels: 3, background: '#773311' } })
  const bytes = await factory.withExif({ IFD0: { Artist: 'Exemplo fictício' } }).toFormat(format).toBuffer()
  return { name: 'Ficticio.' + format, type: 'image/' + format, content: bytes.toString('base64') }
}
const upload = (file, id = first, user = seller, fields = {}, headers = {}) =>
  request('/seller/products/' + id + '/image', 'PUT', { fields, file }, user.cookie, headers)
const files = () => readdirSync(uploadDir).sort()

test('ficheiro com conteúdo adicional, imagem truncada e corpo demasiado grande são rejeitados', async () => {
  const valid = await encode('png')
  const before = files()
  const appended = Buffer.concat([Buffer.from(valid.content, 'base64'), Buffer.from('<html>Exemplo</html>')])
  assert.equal((await upload({ ...valid, content: appended.toString('base64') })).status, 400)
  const corrupt = Buffer.from(valid.content, 'base64')
  corrupt.fill(0, 40, corrupt.length - 12)
  assert.equal((await upload({ ...valid, content: corrupt.toString('base64') })).status, 400)
  assert.equal((await upload({ ...valid, content: 'A'.repeat(7 * 1024 * 1024) })).status, 413)
  assert.deepEqual(files(), before)
})

test('avaliação de visitante sem sessão é de consulta e dados de outro comprador não são aceites', async () => {
  await purchase()
  assert.equal((await mine({ rating: 5 })).status, 200)
  assert.equal((await mine({ rating: 2, userId: buyer.id }, second)).status, 400)
  assert.equal((await mine({ id: 1 }, second, 'DELETE')).status, 400)
  assert.equal((await request(reviews() + '/me')).status, 401)
  assert.equal((await request(reviews() + '/me', 'GET', {}, seller.cookie)).status, 403)
  assert.equal((await list()).average, 5)
})

test('o titular só pode cancelar se todas as quantidades couberem no limite, incluindo a fronteira', async () => {
  const id = await purchase()
  db.prepare('UPDATE products SET stock = 999999, is_active = 0 WHERE id = ?').run(first)
  assert.equal((await status(id, 'cancelled')).status, 200)
  assert.equal(product(first).stock, 1000000)
  assert.equal(product(first).is_active, 0)
  assert.equal((await status(id, 'cancelled')).status, 409)
  assert.equal(product(first).stock, 1000000)
})

for (const format of ['jpeg', 'png', 'webp']) {
  test('imagem ' + format + ': recodificação WebP, metadados e cabeçalhos', async () => {
    const file = await encode(format)
    const source = await sharp(Buffer.from(file.content, 'base64')).metadata()
    assert.ok(source.exif)
    const response = await upload(file)
    assert.equal(response.status, 200)
    const key = response.json.product.imagePath
    assert.match(key, /^[a-f0-9]{32}\.webp$/)
    const image = await fetch(base + '/product-images/' + key)
    assert.equal(image.status, 200)
    assert.equal(image.headers.get('content-type'), 'image/webp')
    assert.equal(image.headers.get('x-content-type-options'), 'nosniff')
    const decoded = await sharp(Buffer.from(await image.arrayBuffer())).metadata()
    assert.equal(decoded.format, 'webp')
    assert.equal(decoded.width, 32)
    assert.equal(decoded.exif, undefined)
    assert.equal(decoded.icc, undefined)
    assert.equal(decoded.xmp, undefined)
    await request('/products/' + first, 'PATCH', { imagePath: null }, seller.cookie)
    assert.equal((await request('/product-images/' + key)).status, 404)
  })
}

test('limite dos bytes e dos píxeis antes de publicar', async () => {
  const file = await encode('png')
  const before = files()
  assert.equal((await upload({ ...file, content: Buffer.alloc(5242881).toString('base64') })).status, 413)
  assert.equal((await upload(await encode('jpeg', 4097, 1))).status, 400)
  assert.equal((await upload(await encode('png', 1, 4097))).status, 400)
  assert.equal((await upload(await encode('webp', 3500, 3500))).status, 400)
  assert.deepEqual(files(), before)
})

test('extensão, MIME, formato real e caminhos hostis', async () => {
  const file = await encode('png')
  for (const name of ['x.svg', 'x.jpg', 'x.png.exe', 'x.txt.png', 'x.zip', 'x.js', 'x.html', '../x.png', 'a\\x.png', '/x.png']) {
    assert.equal((await upload({ ...file, name })).status, 400)
  }
  for (const type of ['text/html', 'image/jpeg', 'image/svg+xml', 'application/zip']) {
    assert.equal((await upload({ ...file, type })).status, 400)
  }
  for (const content of ['%', '', Buffer.from('<svg></svg>').toString('base64'), file.content.slice(0, 64)]) {
    assert.equal((await upload({ ...file, content })).status, 400)
  }
  assert.equal((await upload({ ...file, name: 'x.jpg', type: 'image/jpeg' })).status, 400)
  assert.equal((await request('/product-images/..%2Fschema.sql')).status, 404)
})

test('imagens exigem autenticação, perfil, propriedade, origem e proteção CSRF', async () => {
  const file = await encode('png')
  const previous = files()
  assert.equal((await upload(file, first, { cookie: '' })).status, 401)
  assert.equal((await upload(file, first, buyer)).status, 403)
  assert.equal((await upload(file, first, other)).status, 404)
  for (const headers of [{ Origin: '' }, { 'X-PW-Request': '' }]) {
    assert.equal((await upload(file, first, seller, {}, headers)).status, 403)
  }
  assert.deepEqual(files(), previous)
})

test('substituição válida, rollback por categoria e conservação de ficheiro partilhado', async () => {
  const before = files()
  const file = await encode('png')
  const a = (await upload(file)).json.product.imagePath
  assert.equal((await upload(file, first, seller, { categoryId: 999999 })).status, 400)
  assert.equal(product(first).image_path, a)
  assert.deepEqual(files(), [...before, a].sort())
  const b = (await upload(file)).json.product.imagePath
  assert.notEqual(a, b)
  assert.ok(!files().includes(a))
  assert.equal((await request('/products/' + next, 'PATCH', { imagePath: b }, other.cookie)).status, 400)
  db.prepare('UPDATE products SET image_path = ? WHERE id = ?').run(b, next)
  assert.equal((await request('/products/' + first, 'PATCH', { imagePath: null }, seller.cookie)).status, 200)
  assert.ok(files().includes(b))
  await request('/products/' + next, 'DELETE', {}, other.cookie)
  assert.deepEqual(files(), before)
})

test('criação com imagem é atómica e a desativação retira a imagem do acesso público', async () => {
  const file = await encode('jpeg')
  const fields = { name: 'Artigo fictício', description: 'Ensaio', price: '1,30', stock: 3, categoryId: product(first).category_id }
  const route = '/seller/products/with-image'
  const before = files()
  assert.equal((await request(route, 'POST', { fields: { ...fields, sellerId: other.id }, file }, seller.cookie)).status, 400)
  assert.deepEqual(files(), before)
  const result = await request(route, 'POST', { fields, file }, seller.cookie)
  assert.equal(result.status, 201)
  const { id, imagePath } = result.json.product
  assert.equal(product(id).seller_id, seller.id)
  assert.equal((await request('/products/' + id, 'PATCH', { isActive: false }, seller.cookie)).status, 200)
  assert.equal((await request('/product-images/' + imagePath)).status, 404)
  const ownerUrl = '/seller/products/' + id + '/image'
  assert.equal((await request(ownerUrl)).status, 401)
  assert.equal((await request(ownerUrl, 'GET', {}, other.cookie)).status, 404)
  const privateView = await fetch(base + ownerUrl, { headers: { Cookie: seller.cookie } })
  assert.equal(privateView.status, 200)
  assert.equal(privateView.headers.get('content-type'), 'image/webp')
  await privateView.arrayBuffer()
  await request('/products/' + id, 'DELETE', {}, seller.cookie)
  assert.deepEqual(files(), before)
})

test('média com duas compras do mesmo artigo e cancelamento revoga só a última elegibilidade', async () => {
  const a = await purchase()
  const b = await purchase()
  await purchase([first], second)
  await mine({ rating: 4, comment: 'Ensaio fictício' })
  await mine({ rating: 1 }, second)
  assert.equal((await list()).average, 2.5)
  await status(a, 'cancelled')
  assert.equal((await list()).average, 2.5)
  assert.equal((await status(b, 'cancelled')).status, 200)
  assert.deepEqual((await list()).reviews.map(r => r.rating), [1])
  const own = (await mine({}, buyer, 'GET')).json
  assert.equal(own.eligible, false)
  assert.equal(own.review.comment, 'Ensaio fictício')
  assert.equal((await mine({ rating: 5 })).status, 403)
  await purchase()
  assert.equal((await list()).average, 2.5)
  assert.equal((await list()).count, 2)
})

test('mesmo navegador, troca de comprador roda o cookie e isola os favoritos', async () => {
  const one = await request('/auth/login', 'POST', accounts[1])
  assert.equal((await fav(first, 'PUT', one)).status, 200)
  const two = await request('/auth/login', 'POST', accounts[0], one.cookie)
  assert.equal(two.status, 200)
  assert.notEqual(two.cookie, one.cookie)
  assert.deepEqual(await saved(two), [])
  assert.equal((await request('/favorites', 'GET', {}, one.cookie)).status, 401)
  assert.equal((await saved(second)).length, 1)
})

test('cada estado aceita apenas os destinos documentados e nenhum comprador o pode alterar', async () => {
  const id = await purchase()
  const allowed = {
    pending: ['processing', 'cancelled'], processing: ['shipped'], shipped: ['delivered'],
    delivered: [], cancelled: [],
  }
  for (const [source, destinations] of Object.entries(allowed)) {
    db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(source, id)
    assert.deepEqual((await detail(id)).transitions, destinations)
    for (const target of Object.keys(allowed)) {
      db.exec('SAVEPOINT transitionCase')
      assert.equal((await status(id, target)).status, destinations.includes(target) ? 200 : 409)
      db.exec('ROLLBACK TO transitionCase; RELEASE transitionCase')
    }
  }
})

test('cancelamento concorrente com dois artigos repõe todas as unidades só uma vez', async () => {
  const secondId = db.prepare('SELECT id FROM products WHERE seller_id = ? AND id <> ? AND stock >= 2')
    .get(seller.id, first).id
  const snapshot = [product(first).stock, product(secondId).stock]
  await change(first, 2)
  const result = await change(secondId, 2)
  const confirmation = await request('/orders', 'POST', {
    version: result.json.version, shippingAddress: 'Rua de Ensaio, Vila Fictícia',
  }, buyer.cookie)
  assert.equal(confirmation.status, 201)
  const id = confirmation.json.order.id
  const before = (await detail(id, buyer)).order
  const stock = () => [product(first).stock, product(secondId).stock]
  assert.deepEqual(stock(), snapshot.map(n => n - 2))
  const responses = await Promise.all([status(id, 'cancelled'), status(id, 'cancelled')])
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409])
  assert.deepEqual(stock(), snapshot)
  assert.equal((await status(id, 'cancelled')).status, 409)
  assert.deepEqual(stock(), snapshot)
  assert.deepEqual((await detail(id, buyer)).order, { ...before, status: 'cancelled' })
})

test('imagens animadas WebP e PNG com controlo de animação são recusadas', async () => {
  const frame = background => sharp({ create: { width: 10, height: 10, channels: 3, background } }).png().toBuffer()
  const frames = await Promise.all([frame('red'), frame('blue')])
  const webp = await sharp(frames, { join: { animated: true } }).webp({ delay: [100, 100] }).toBuffer()
  assert.equal((await sharp(webp).metadata()).pages, 2)
  const file = await encode('webp')
  const before = files()
  assert.equal((await upload({ ...file, content: webp.toString('base64') })).status, 400)
  // Inserir um bloco de controlo APNG com CRC válido logo após o IHDR de ensaio.
  const control = Buffer.alloc(20)
  control.writeUInt32BE(8)
  control.write('acTL', 4)
  control.writeUInt32BE(2, 8)
  control.writeUInt32BE(crc32(control.subarray(4, 16)), 16)
  const png = Buffer.concat([frames[0].subarray(0, 33), control, frames[0].subarray(33)])
  const result = await upload({ ...await encode('png'), content: png.toString('base64') })
  assert.equal(result.status, 400)
  assert.deepEqual(files(), before)
})

test('base64 inválido e limite descodificado exato mesmo com o mesmo comprimento codificado', async () => {
  const file = await encode('jpeg')
  for (const content of ['AAAA!', 'AB==', 'AAA', 'T===', 'AA=A', 'AA A', 'AA\nA', 'data:image/jpeg;base64,AAAA']) {
    assert.equal((await upload({ ...file, content })).status, 400)
  }
  // Dois tamanhos distintos produzem a mesma quantidade de caracteres base64.
  const limit = Buffer.alloc(5000000).toString('base64')
  const above = Buffer.alloc(5000001).toString('base64')
  assert.equal(limit.length, above.length)
  assert.equal((await upload({ ...file, content: limit })).status, 400)
  assert.equal((await upload({ ...file, content: above })).status, 413)
})

test('recodificação reduz o lado maior, conserva proporção e serve com nosniff', async () => {
  const result = await upload(await encode('jpeg', 3600, 1800))
  assert.equal(result.status, 200)
  const response = await fetch(base + '/product-images/' + result.json.product.imagePath)
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
  const metadata = await sharp(Buffer.from(await response.arrayBuffer())).metadata()
  assert.deepEqual([metadata.format, metadata.width, metadata.height], ['webp', 1200, 600])
  await request('/products/' + first, 'PATCH', { imagePath: null }, seller.cookie)
})

test('um pedido normal continua limitado a 16 KiB, mesmo com autenticação', async () => {
  const body = { description: 'x'.repeat(17000) }
  assert.equal((await request('/products/' + first, 'PATCH', body, seller.cookie)).status, 413)
  assert.equal((await request('/favorites/' + first, 'PUT', body, buyer.cookie)).status, 413)
  assert.equal((await request('/seller/products/with-image', 'POST', body)).status, 401)
})

test('duas leituras de corpo pendentes ocupam as duas vagas e a terceira é limitada', async () => {
  const file = await encode('png')
  const payload = JSON.stringify({ file, fields: {} })
  const pending = []
  try {
    for (let i = 0; i < 2; i++) {
      const req = httpRequest(base + '/seller/products/' + first + '/image', {
        method: 'PUT',
        headers: {
          Origin: origin, 'X-PW-Request': '1', Cookie: seller.cookie, 'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload), Connection: 'close',
        },
      })
      req.on('error', () => {})
      pending.push(req)
      const connected = once(req, 'socket')
      req.write(payload.slice(0, 1))
      await connected
    }
    await new Promise(resolve => setTimeout(resolve, 100))
    assert.equal((await upload(file)).status, 429)
  } finally {
    for (const req of pending) req.destroy()
  }
  await new Promise(resolve => setTimeout(resolve, 100))
  assert.equal((await upload(file)).status, 200)
  await request('/products/' + first, 'PATCH', { imagePath: null }, seller.cookie)
})

test('uma falha de gravação não altera a referência e a limpeza ignora caminhos inválidos', async () => {
  const original = product(first)
  const file = await encode('png')
  const bytes = await encodeImage(file)
  const dir = mkdtempSync(join(tmpdir(), 'pw-storage-'))
  const blocked = join(dir, 'ocupado')
  try {
    writeFileSync(blocked, 'Ficheiro de ensaio')
    assert.throws(() => saveImage(db, blocked, first, seller.id, {}, bytes))
    assert.equal(product(first).image_path, original.image_path)
    for (const name of ['../ocupado', '..\\ocupado', 'ocupado', 'https://example.invalid/imagem.webp']) {
      removeUnused(db, uploadDir, name)
    }
    assert.equal(readFileSync(blocked, 'utf8'), 'Ficheiro de ensaio')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
