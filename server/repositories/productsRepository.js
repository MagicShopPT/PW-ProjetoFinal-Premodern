import { ProductError } from '../services/productValidation.js'

export function insertProduct(db, { sellerId, categoryId, name, description, priceCents, stock, imagePath = null }) {
  return db.prepare(`
    INSERT INTO products (seller_id, category_id, name, description, price_cents, stock, image_path)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(sellerId, categoryId, name, description, priceCents, stock, imagePath).lastInsertRowid
}

export function byCategory(db, categoryId) {
  return db.prepare(`
    SELECT * FROM products WHERE category_id = ? AND is_active = 1 ORDER BY price_cents, id
  `).all(categoryId)
}

export function bySeller(db, sellerId) {
  return db.prepare('SELECT * FROM products WHERE seller_id = ? ORDER BY id').all(sellerId)
}

// A única parte variável da ordenação vem desta lista fechada.
const sortOptions = new Map([
  ['recent', 'p.created_at DESC, p.id DESC'],
  ['name', 'p.name COLLATE NOCASE ASC, p.id ASC'],
  ['price_asc', 'p.price_cents ASC, p.id ASC'],
  ['price_desc', 'p.price_cents DESC, p.id ASC'],
])

const columns = `
  p.id, p.name, p.description, p.category_id AS categoryId, c.name AS category,
  p.price_cents AS priceCents, p.stock, p.image_path AS imagePath,
  u.first_name AS sellerName
`
const ownership = `p.is_active AS isActive,
      EXISTS (SELECT 1 FROM order_items WHERE product_id = p.id) AS hasHistory`
const tables = `
  FROM products p
  JOIN categories c ON c.id = p.category_id
  JOIN users u ON u.id = p.seller_id
`

export function pageOfProducts(db, { search, category, sort, page, limit }, sellerId = null) {
  const order = sortOptions.get(sort)
  if (!order) throw new ProductError('Ordenação inválida.')
  const filters = []
  const values = []
  if (sellerId === null) {
    filters.push('p.is_active = 1')
  } else {
    filters.push('p.seller_id = ?')
    values.push(sellerId)
  }
  if (category !== null) {
    filters.push('p.category_id = ?')
    values.push(category)
  }
  if (search) {
    // O ponto de exclamação é o escape do LIKE, incluindo para ele próprio.
    const pattern = '%' + search.replace(/[!%_]/g, '!$&') + '%'
    filters.push("(p.name LIKE ? ESCAPE '!' OR p.description LIKE ? ESCAPE '!')")
    values.push(pattern, pattern)
  }
  const source = tables + ' WHERE ' + filters.join(' AND ')
  const count = db.prepare('SELECT count(*) ' + source).pluck()
  const privateFields = sellerId === null ? '' : ', ' + ownership
  const list = db.prepare(`
    SELECT ${columns}${privateFields}
    ${source} ORDER BY ${order} LIMIT ? OFFSET ?
  `)
  return db.transaction(() => {
    const total = count.get(...values)
    const products = list.all(...values, limit, (page - 1) * limit)
    return { products, page, limit, total, totalPages: Math.ceil(total / limit) }
  })()
}

export function publicProduct(db, id) {
  return db.prepare(`SELECT ${columns} ${tables} WHERE p.id = ? AND p.is_active = 1`).get(id)
}

export function ownedProduct(db, id, sellerId) {
  return db.prepare(`
    SELECT ${columns}, ${ownership}
    ${tables} WHERE p.id = ? AND p.seller_id = ?
  `).get(id, sellerId)
}

export function updateProduct(db, id, sellerId, product) {
  const { name, description, categoryId, priceCents, stock, imagePath, isActive } = product
  db.prepare(`
    UPDATE products SET name = ?, description = ?, category_id = ?, price_cents = ?,
      stock = ?, image_path = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND seller_id = ?
  `).run(name, description, categoryId, priceCents, stock, imagePath, Number(isActive), id, sellerId)
}

export function removeProduct(db, id, sellerId) {
  return db.prepare(`
    DELETE FROM products WHERE id = ? AND seller_id = ?
      AND NOT EXISTS (SELECT 1 FROM order_items WHERE product_id = products.id)
  `).run(id, sellerId).changes
}

export function imageUse(db, reference) {
  return db.prepare(`
    SELECT count(*) AS referencesCount, max(is_active) AS published
    FROM products WHERE image_path = ?
  `).get(reference)
}
