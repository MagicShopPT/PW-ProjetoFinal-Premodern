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

// O EXISTS evita contar a mesma avaliação várias vezes quando há várias compras.
const purchase = `EXISTS (
  SELECT 1 FROM order_items i JOIN orders o ON o.id = i.order_id
  WHERE i.product_id = r.product_id AND o.buyer_id = r.user_id AND o.status <> 'cancelled'
)`

export function publishedReviews(db, id) {
  return db.prepare(`
    SELECT r.rating, r.comment, r.created_at AS createdAt, u.first_name AS author
    FROM reviews r JOIN users u ON u.id = r.user_id
    WHERE r.product_id = ? AND ${purchase}
    ORDER BY r.created_at DESC, r.id DESC
  `).all(id)
}

export function personalReview(db, productId, userId) {
  const review = db.prepare(`
    SELECT rating, comment, created_at AS createdAt FROM reviews WHERE product_id = ? AND user_id = ?
  `).get(productId, userId)
  const eligible = db.prepare(`
    SELECT 1 FROM order_items i JOIN orders o ON o.id = i.order_id
    WHERE i.product_id = ? AND o.buyer_id = ? AND o.status <> 'cancelled' LIMIT 1
  `).get(productId, userId)
  return { eligible: Boolean(eligible), review: review ?? null }
}

export function saveReview(db, productId, userId, rating, comment) {
  db.prepare(`
    INSERT INTO reviews(product_id, user_id, rating, comment) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, product_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment
  `).run(productId, userId, rating, comment)
}

export function removeReview(db, productId, userId) {
  return db.prepare('DELETE FROM reviews WHERE product_id = ? AND user_id = ?').run(productId, userId).changes
}
