export function findById(db, id) {
  return db.prepare('SELECT id, first_name, last_name, email, role FROM users WHERE id = ?').get(id)
}

export function credentialsByEmail(db, email) {
  return db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email)
}

export function updateNames(db, id, firstName, lastName) {
  db.prepare(`
    UPDATE users SET first_name = ?, last_name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
  `).run(firstName, lastName, id)
  return findById(db, id)
}

export function findByEmail(db, email) {
  return db.prepare(`
    SELECT id, first_name, last_name, email, role FROM users WHERE email = ?
  `).get(email)
}

export function insertBuyer(db, { firstName, lastName, email, passwordHash }) {
  return db.prepare(`
    INSERT INTO users (first_name, last_name, email, password_hash)
    VALUES (?, ?, ?, ?)
  `).run(firstName, lastName, email, passwordHash).lastInsertRowid
}
