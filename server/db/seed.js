import { randomBytes, scryptSync } from 'node:crypto'
import { runScript } from './connection.js'
import { initialize } from './init.js'
import { insertBuyer } from '../repositories/usersRepository.js'
import { insertCategory } from '../repositories/categoriesRepository.js'
import { insertProduct } from '../repositories/productsRepository.js'
import { insertReview } from '../repositories/reviewsRepository.js'
import { insertFavorite } from '../repositories/favoritesRepository.js'

// Cada conta recebe um segredo aleatório descartado logo após a derivação.
function demoHash() {
  const salt = randomBytes(16)
  const hash = scryptSync(randomBytes(32), salt, 64, { N: 131072, maxmem: 256 * 1024 * 1024 })
  return ['scrypt', 131072, 8, 1, salt.toString('hex'), hash.toString('hex')].join('$')
}

function demoSeller(db, name, email) {
  return db.prepare(`
    INSERT INTO users (first_name, last_name, email, password_hash, role)
    VALUES (?, 'Demonstração', ?, ?, 'seller')
  `).run(name, email, demoHash()).lastInsertRowid
}

export function seed(db) {
  return db.transaction(() => {
    initialize(db)
    const populated = db.prepare(`
      SELECT EXISTS (SELECT 1 FROM users) OR EXISTS (SELECT 1 FROM categories)
    `).pluck().get()
    if (populated) return 'Já existem dados. Inserção de demonstração omitida.'

    const buyer = insertBuyer(db, {
      firstName: 'Cliente A', lastName: 'Exemplo', email: 'a@example.invalid', passwordHash: demoHash(),
    })
    const otherBuyer = insertBuyer(db, {
      firstName: 'Cliente B', lastName: 'Exemplo', email: 'b@example.invalid', passwordHash: demoHash(),
    })
    const north = demoSeller(db, 'Loja Norte', 'norte@example.invalid')
    const south = demoSeller(db, 'Loja Sul', 'sul@example.invalid')

    const samples = [
      ['T-shirts', 't-shirts', 'T-shirt Castelo', north, 1900, 12],
      ['Bonés', 'bones', 'Boné Torre', north, 1250, 0],
      ['Gorros', 'gorros', 'Gorro Inverno', south, 1100, 5],
      ['Patches', 'patches', 'Patch Escudo', north, 350, 20],
      ['Playmats', 'playmats', 'Playmat Fortaleza', south, 2500, 7],
      ['Pins', 'pins', 'Pin Bandeira', south, 275, 16],
    ]
    const ids = samples.map(([category, slug, name, sellerId, priceCents, stock]) => {
      const categoryId = insertCategory(db, category, slug)
      return insertProduct(db, {
        sellerId, categoryId, name, description: 'Artigo fictício para demonstração académica.',
        priceCents, stock,
      })
    })
    const [shirt, cap, beanie, patch, mat, pin] = ids
    const order = db.prepare(`
      INSERT INTO orders (buyer_id, status, shipping_address, total_cents)
      VALUES (?, ?, ?, ?)
    `)
    const item = db.prepare(`
      INSERT INTO order_items (order_id, product_id, seller_id, product_name, quantity, unit_price_cents)
      SELECT ?, id, seller_id, name, ?, price_cents FROM products WHERE id = ?
    `)
    const first = order.run(buyer, 'delivered', 'Rua Fictícia 1, 0000-000 Exemplo, PT', 2600).lastInsertRowid
    item.run(first, 1, shirt)
    item.run(first, 2, patch)
    const second = order.run(otherBuyer, 'pending', 'Rua Fictícia 2, 0000-000 Exemplo, PT', 3050).lastInsertRowid
    item.run(second, 1, mat)
    item.run(second, 2, pin)

    insertReview(db, buyer, shirt, 5, 'Boa impressão.')
    insertReview(db, buyer, patch, 4, 'Cores bem definidas.')
    insertFavorite(db, buyer, cap)
    insertFavorite(db, otherBuyer, beanie)
    return 'Dados académicos inseridos.'
  }).immediate()
}

if (import.meta.main) runScript(seed)
