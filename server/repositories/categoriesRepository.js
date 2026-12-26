export function insertCategory(db, name, slug) {
  return db.prepare('INSERT INTO categories (name, slug) VALUES (?, ?)').run(name, slug).lastInsertRowid
}

export function listCategories(db) {
  return db.prepare('SELECT id, name, slug FROM categories ORDER BY name').all()
}
