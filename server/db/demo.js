import { seedCatalog } from './catalog.js'
import { changeCart, checkout, readCart } from '../services/orders.js'
import { insertFavorite } from '../repositories/favoritesRepository.js'
import { insertReview } from '../repositories/reviewsRepository.js'
import { randomBytes } from 'node:crypto'
import { openAccountDatabase } from './accounts.js'
import { hashPassword } from '../services/passwords.js'

export async function createDemoAccounts(db) {
  const accounts = []
  for (const [prefix, role] of [['comprador', 'buyer'], ['vendedor', 'seller']]) {
    for (const number of [1, 2]) {
      const email = prefix + number + '@example.invalid'
      const password = randomBytes(18).toString('base64url')
      const hash = await hashPassword(password)
      accounts.push({ prefix, number, email, role, password, hash })
    }
  }
  const insert = db.prepare(`
    INSERT INTO users (first_name, last_name, email, password_hash, role)
    VALUES (?, ?, ?, ?, ?)
  `)
  db.transaction(() => {
    if (db.prepare('SELECT 1 FROM users').get()) throw new Error('Demonstração já preparada.')
    for (const account of accounts) {
      insert.run(account.prefix, 'Exemplo ' + account.number, account.email, account.hash, account.role)
    }
  }).immediate()
  return accounts.map(({ email, password }) => ({ email, password }))
}

// Usa o checkout da aplicação para preservar preços, vendedores e descontos reais de stock.
export async function prepareDemo(db) {
  const existing = db.prepare('SELECT 1 FROM users UNION ALL SELECT 1 FROM categories LIMIT 1').get()
  if (existing) throw new Error('Demonstração já preparada.')
  const accounts = await createDemoAccounts(db)
  db.transaction(() => {
    seedCatalog(db)
    const buyers = db.prepare("SELECT id FROM users WHERE role = 'buyer' ORDER BY email").pluck().all()
    const active = db.prepare('SELECT id FROM products WHERE is_active = 1 AND stock > 1 ORDER BY id').pluck().all()
    const [shirt, cap, mat] = active

    function purchase(userId, ids, status) {
      const session = { userId }
      for (const id of ids) {
        const { version } = readCart(db, session)
        changeCart(db, session, id, 'PUT', { version, quantity: 1 })
      }
      const { order } = checkout(db, session, {
        version: session.cart.version, shippingAddress: 'Rua de Demonstração, 1, Vila Fictícia',
      })
      // Apenas para os exemplos iniciais, sem acrescentar rotas nem mudar as regras da loja.
      db.prepare('UPDATE orders SET status = ? WHERE id = ?').run(status, order.id)
    }

    purchase(buyers[0], [shirt], 'delivered')
    purchase(buyers[1], [cap], 'processing')
    purchase(buyers[1], [mat], 'pending')
    purchase(buyers[0], [shirt, cap], 'pending')
    insertFavorite(db, buyers[0], cap)
    insertFavorite(db, buyers[1], mat)
    insertReview(db, buyers[0], shirt, 5, 'Impressão nítida. Exemplo fictício.')
    insertReview(db, buyers[1], cap, 4, 'Ajuste confortável. Exemplo fictício.')

    db.prepare(`
      INSERT INTO products (seller_id, category_id, name, description, price_cents, stock, image_path, is_active)
      SELECT seller_id, category_id, ?, ?, price_cents, 3, image_path, 0 FROM products WHERE id = ?
    `).run('Amostra de reserva', 'Artigo fictício inativo para a demonstração.', shirt)
  }).immediate()
  return accounts
}

if (import.meta.main) {
  if (!process.stdout.isTTY || process.env.NODE_ENV === 'production') {
    throw new Error('Use apenas um terminal académico local e interativo.')
  }
  let db
  try {
    db = openAccountDatabase({ createDemo: true })
    const accounts = await prepareDemo(db)
    // Apresentação exclusiva no terminal do avaliador, sem redirecionamento para logs.
    process.stdout.write('Guarde estas credenciais académicas em privado. Só serão apresentadas uma vez.\n')
    for (const { email, password } of accounts) process.stdout.write(email + '  ' + password + '\n')
  } catch (error) {
    console.error(error.code === 'EEXIST' ? 'Base académica já existente. Dados preservados.' : 'Falha ao preparar a demonstração.')
    process.exitCode = 1
  } finally {
    db?.close()
  }
}
