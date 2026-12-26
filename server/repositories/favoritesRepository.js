export function insertFavorite(db, userId, productId) {
  return db.prepare('INSERT INTO favorites (user_id, product_id) VALUES (?, ?)').run(userId, productId)
}

export function favoritesForBuyer(db, userId) {
  return db.prepare('SELECT product_id FROM favorites WHERE user_id = ? ORDER BY product_id').pluck().all(userId)
}

export function favoriteProducts(db, userId) {
  // Para um artigo retirado só se devolve a referência já escolhida pelo comprador.
  return db.prepare(`
    SELECT f.product_id AS id, p.name, p.price_cents AS priceCents, p.stock, p.image_path AS imagePath
    FROM favorites f LEFT JOIN products p ON p.id = f.product_id AND p.is_active = 1
    WHERE f.user_id = ? ORDER BY f.created_at DESC, f.product_id DESC
  `).all(userId)
}

export function keepFavorite(db, userId, productId) {
  db.prepare(`
    INSERT INTO favorites(user_id, product_id) VALUES (?, ?) ON CONFLICT(user_id, product_id) DO NOTHING
  `).run(userId, productId)
}

export function removeFavorite(db, userId, productId) {
  db.prepare('DELETE FROM favorites WHERE user_id = ? AND product_id = ?').run(userId, productId)
}
