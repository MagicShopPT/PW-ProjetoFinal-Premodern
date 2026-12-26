export function insertFavorite(db, userId, productId) {
  return db.prepare('INSERT INTO favorites (user_id, product_id) VALUES (?, ?)').run(userId, productId)
}

export function favoritesForBuyer(db, userId) {
  return db.prepare('SELECT product_id FROM favorites WHERE user_id = ? ORDER BY product_id').pluck().all(userId)
}
