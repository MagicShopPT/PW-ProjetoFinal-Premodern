import { isUpload } from './imageReference.js'
import { randomUUID, createHash } from 'node:crypto'
import * as orders from '../repositories/ordersRepository.js'
import { images } from './productValidation.js'

const maxLines = 50
const maxQuantity = 99
const maxPrice = 999999999
const maxTotal = maxLines * maxQuantity * maxPrice

export class OrderError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

function checkFields(body, keys) {
  if (Object.keys(body).length !== keys.length || keys.some(k => !Object.hasOwn(body, k))) {
    throw new OrderError('Campos do pedido inválidos.')
  }
}

function currentCart(session) {
  session.cart ??= { version: randomUUID(), lines: new Map() }
  return session.cart
}

function checkVersion(cart, version) {
  if (typeof version !== 'string') throw new OrderError('Indique a versão do carrinho.')
  if (cart.version !== version) throw new OrderError('O carrinho mudou. Atualize antes de continuar.', 409)
}

function validPrice(price) {
  return Number.isSafeInteger(price) && price >= 0 && price <= maxPrice
}

function subtotal(price, quantity) {
  if (!validPrice(price)) {
    throw new OrderError('Preço fora dos limites do catálogo.', 409)
  }
  return price * quantity
}

// Um artigo sem histórico pode ser apagado e o SQLite pode reutilizar o seu id.
function matchesLine(product, line) {
  return product && product.sellerId === line.sellerId && product.name === line.name
}

export function readCart(db, session) {
  const cart = currentCart(session)
  let totalCents = 0
  const items = []
  for (const [productId, line] of cart.lines) {
    const current = orders.cartProduct(db, productId)
    const product = matchesLine(current, line) && validPrice(current.priceCents) ? current : null
    const priceCents = product?.priceCents ?? null
    if (line.priceCents !== priceCents) {
      cart.version = randomUUID()
      line.priceCents = priceCents
    }
    const subtotalCents = product ? subtotal(priceCents, line.quantity) : 0
    totalCents += subtotalCents
    items.push({
      productId, quantity: line.quantity, name: product?.name ?? 'Artigo indisponível',
      stock: product?.stock ?? 0, priceCents, subtotalCents,
      previousPriceCents: product && line.initialPrice !== priceCents ? line.initialPrice : null,
      imagePath: images.has(product?.imagePath) || isUpload(product?.imagePath) ? product.imagePath : null,
      available: Boolean(product && product.stock >= line.quantity),
    })
  }
  return { version: cart.version, items, totalCents }
}

export function changeCart(db, session, id, method, body) {
  const cart = currentCart(session)
  const remove = method === 'DELETE'
  checkFields(body, remove ? ['version'] : ['version', 'quantity'])
  checkVersion(cart, body.version)
  if (remove) {
    if (id === null) cart.lines.clear()
    else cart.lines.delete(id)
  } else {
    const { quantity } = body
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > maxQuantity) {
      throw new OrderError('Escolha uma quantidade inteira entre 1 e 99.')
    }
    if (!cart.lines.has(id) && cart.lines.size >= maxLines) throw new OrderError('Limite de 50 produtos distintos.')
    const product = orders.cartProduct(db, id)
    if (!product) throw new OrderError('Artigo indisponível.', 404)
    if (product.stock < quantity) throw new OrderError('Stock insuficiente. Reveja o carrinho.', 409)
    subtotal(product.priceCents, quantity)
    const existing = cart.lines.get(id)
    if (existing && !matchesLine(product, existing)) {
      throw new OrderError('O artigo mudou. Remova a linha antes de escolher o novo artigo.', 409)
    }
    cart.lines.set(id, {
      quantity, priceCents: product.priceCents, sellerId: product.sellerId, name: product.name,
      initialPrice: existing?.initialPrice ?? product.priceCents,
    })
  }
  cart.version = randomUUID()
  return readCart(db, session)
}

// A reserva de escrita antecede a leitura dos preços. Qualquer exceção desfaz a reserva e as escritas.
function placeOrder(db, buyerId, address, cart) {
  return db.transaction(() => {
    const lines = []
    let total = 0
    for (const [id, line] of cart.lines) {
      const product = orders.cartProduct(db, id)
      if (!matchesLine(product, line) || product.priceCents !== line.priceCents) {
        throw new OrderError('O catálogo mudou. Atualize e confirme novamente os artigos e preços.', 409)
      }
      const { quantity } = line
      total += subtotal(product.priceCents, quantity)
      if (!Number.isSafeInteger(total) || total > maxTotal) throw new OrderError('Total excessivo.')
      if (orders.takeStock(db, id, quantity) !== 1) throw new OrderError('Stock insuficiente. Reveja o carrinho.', 409)
      lines.push({ product, quantity })
    }
    const id = orders.insertOrder(db, buyerId, address, total)
    for (const { product, quantity } of lines) {
      if (orders.insertLine(db, id, product, quantity) !== 1) throw new Error('Linha em falta.')
    }
    const saved = orders.orderHistory(db, { id: buyerId, role: 'buyer' }, id)[0]
    if (saved?.totalCents !== total) throw new Error('Total incoerente.')
    return { id, totalCents: total }
  }).immediate()
}

export function checkout(db, session, body) {
  checkFields(body, ['version', 'shippingAddress'])
  const raw = body.shippingAddress
  const address = typeof raw === 'string' && raw.trim()
  if (!address || raw.length > 200 || !raw.isWellFormed() || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(raw)) {
    throw new OrderError('Indique uma morada fictícia numa linha, até 200 caracteres.')
  }
  const fingerprint = createHash('sha256').update(address).digest('hex')
  const previous = session.lastOrder
  if (previous && previous.version === body.version) {
    if (previous.fingerprint !== fingerprint) throw new OrderError('Esta operação já foi confirmada.', 409)
    return { order: previous.order, replay: true }
  }
  const cart = currentCart(session)
  checkVersion(cart, body.version)
  if (!cart.lines.size) throw new OrderError('O carrinho está vazio.')
  const order = placeOrder(db, session.userId, address, cart)
  // Sem await entre o commit e o consumo da versão nesta instância.
  session.lastOrder = { version: cart.version, fingerprint, order }
  delete session.cart
  return { order, replay: false }
}

const transitions = new Map([
  ['pending', ['processing', 'cancelled']],
  ['processing', ['shipped']],
  ['shipped', ['delivered']],
  ['delivered', []],
  ['cancelled', []],
])

export function sellerOptions(db, id, sellerId) {
  const order = orders.saleScope(db, id, sellerId)
  if (!order) throw new OrderError('Encomenda não encontrada.', 404)
  const mixed = order.vendors > 1
  return { mixed, status: order.status, transitions: mixed ? [] : transitions.get(order.status) }
}

export function changeStatus(db, id, sellerId, body) {
  checkFields(body, ['status'])
  if (!transitions.has(body.status)) throw new OrderError('Estado desconhecido.')
  return db.transaction(() => {
    const options = sellerOptions(db, id, sellerId)
    if (options.mixed) throw new OrderError('Uma venda partilhada é apenas de consulta.', 403)
    const current = options.status
    if (!options.transitions.includes(body.status) || orders.advanceOrder(db, id, current, body.status) !== 1) {
      throw new OrderError('Transição indisponível. Consulte o estado atual.', 409)
    }
    if (body.status === 'cancelled' && !orders.restoreStock(db, id, sellerId)) {
      throw new OrderError('Não foi possível repor o stock dentro do limite de 1 000 000 unidades.', 409)
    }
    return { status: body.status }
  }).immediate()
}
