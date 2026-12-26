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
