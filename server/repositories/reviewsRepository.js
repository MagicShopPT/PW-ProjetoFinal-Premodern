export function insertReview(db, userId, productId, rating, comment) {
  return db.prepare(`
    INSERT INTO reviews (user_id, product_id, rating, comment) VALUES (?, ?, ?, ?)
  `).run(userId, productId, rating, comment)
}

export function reviewsForProduct(db, productId) {
  return db.prepare(`
    SELECT rating, comment, created_at FROM reviews WHERE product_id = ? ORDER BY created_at DESC, id DESC
  `).all(productId)
}
