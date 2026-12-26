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
