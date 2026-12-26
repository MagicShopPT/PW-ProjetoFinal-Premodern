import { randomBytes } from 'node:crypto'
import { openAccountDatabase } from './accounts.js'
import { hashPassword } from '../services/passwords.js'

export async function createDemoAccounts(db) {
  const accounts = []
  for (const [prefix, role] of [['comprador', 'buyer'], ['vendedor', 'seller']]) {
    for (const number of [1, 2]) {
      const email = prefix + number + '@example.invalid'
      const password = randomBytes(18).toString('base64url')
      const hash = await hashPassword(password)
      accounts.push({ prefix, number, email, role, password, hash })
    }
  }
  const insert = db.prepare(`
    INSERT INTO users (first_name, last_name, email, password_hash, role)
    VALUES (?, ?, ?, ?, ?)
  `)
  db.transaction(() => {
    if (db.prepare('SELECT 1 FROM users').get()) throw new Error('Demonstração já preparada.')
    for (const account of accounts) {
      insert.run(account.prefix, 'Exemplo ' + account.number, account.email, account.hash, account.role)
    }
  }).immediate()
  return accounts.map(({ email, password }) => ({ email, password }))
}

if (import.meta.main) {
  if (!process.stdout.isTTY || process.env.NODE_ENV === 'production') {
    throw new Error('Use apenas um terminal académico local e interativo.')
  }
  let db
  try {
    db = openAccountDatabase({ createDemo: true })
    const accounts = await createDemoAccounts(db)
    // Apresentação exclusiva no terminal do avaliador, sem redirecionamento para logs.
    process.stdout.write('Guarde estas credenciais académicas em privado. Só serão apresentadas uma vez.\n')
    for (const { email, password } of accounts) process.stdout.write(email + '  ' + password + '\n')
  } catch (error) {
    console.error(error.code === 'EEXIST' ? 'Base académica já existente. Dados preservados.' : 'Falha ao preparar a demonstração.')
    process.exitCode = 1
  } finally {
    db?.close()
  }
}
