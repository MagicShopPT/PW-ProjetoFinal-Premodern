export function cartProduct(db, id) {
  return db.prepare(`
    SELECT id, seller_id AS sellerId, name, stock, price_cents AS priceCents, image_path AS imagePath
    FROM products WHERE id = ? AND is_active = 1
  `).get(id)
}

export function takeStock(db, id, quantity) {
  return db.prepare(`
    UPDATE products SET stock = stock - ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND is_active = 1 AND stock >= ?
  `).run(quantity, id, quantity).changes
}

export function insertOrder(db, buyerId, address, total) {
  return db.prepare(`
    INSERT INTO orders (buyer_id, shipping_address, total_cents) VALUES (?, ?, ?)
  `).run(buyerId, address, total).lastInsertRowid
}

export function insertLine(db, orderId, product, quantity) {
  return db.prepare(`
    INSERT INTO order_items (order_id, product_id, seller_id, product_name, quantity, unit_price_cents)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(orderId, product.id, product.sellerId, product.name, quantity, product.priceCents).changes
}

// O filtro aplica-se antes da soma. A consulta de vendas nunca seleciona a morada.
export function orderHistory(db, user, id = null) {
  const seller = user.role === 'seller'
  const owner = seller ? 'i.seller_id' : 'o.buyer_id'
  const address = !seller && id ? ', o.shipping_address AS shippingAddress' : ''
  return db.prepare(`
    SELECT o.id, o.created_at AS createdAt, o.status, SUM(i.subtotal_cents) AS totalCents ${address}
    FROM orders o JOIN order_items i ON o.id = i.order_id
    WHERE ${owner} = ? AND (? IS NULL OR o.id = ?)
    GROUP BY o.id ORDER BY o.created_at DESC, o.id DESC
  `).all(user.id, id, id)
}

export function visibleLines(db, user, id) {
  const owner = user.role === 'seller' ? 'i.seller_id' : 'o.buyer_id'
  return db.prepare(`
    SELECT i.product_id AS productId, i.product_name AS name, i.quantity,
           i.unit_price_cents AS priceCents, i.subtotal_cents AS subtotalCents
    FROM order_items i JOIN orders o ON o.id = i.order_id
    WHERE o.id = ? AND ${owner} = ? ORDER BY i.id
  `).all(id, user.id)
}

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

export function saleScope(db, id, sellerId) {
  return db.prepare(`
    SELECT o.status, COUNT(DISTINCT i.seller_id) AS vendors
    FROM orders o JOIN order_items i ON i.order_id = o.id
    WHERE o.id = ?
    GROUP BY o.id HAVING SUM(i.seller_id = ?) > 0
  `).get(id, sellerId)
}

export function advanceOrder(db, id, current, target) {
  return db.prepare(`
    UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status = ?
  `).run(target, id, current).changes
}

export function restoreStock(db, id, sellerId) {
  const quantities = db.prepare(`
    SELECT product_id, SUM(quantity) AS units FROM order_items
    WHERE order_id = ? AND seller_id = ? GROUP BY product_id
  `).all(id, sellerId)
  const restore = db.prepare(`
    UPDATE products SET stock = stock + ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND seller_id = ? AND stock <= 1000000 - ?
  `)
  for (const { product_id, units } of quantities) {
    if (restore.run(units, product_id, sellerId, units).changes !== 1) return false
  }
  return quantities.length > 0
}
