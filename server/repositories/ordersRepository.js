export function itemsForOrder(db, orderId) {
  return db.prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id').all(orderId)
}

export function ordersForSeller(db, sellerId) {
  return db.prepare(`
    SELECT DISTINCT o.id, o.status, o.created_at
    FROM order_items AS i JOIN orders AS o ON o.id = i.order_id
    WHERE i.seller_id = ? ORDER BY o.created_at DESC, o.id DESC
  `).all(sellerId)
}
