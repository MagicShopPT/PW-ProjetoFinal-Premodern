import Database from 'better-sqlite3'
import { fileURLToPath } from 'node:url'

const developmentFile = fileURLToPath(new URL('./premodern.sqlite', import.meta.url))

export function openDatabase(filename) {
  const db = new Database(filename)
  try {
    db.pragma('foreign_keys = ON')
    // O SQLite só executa os triggers de DELETE implícito de REPLACE com esta opção.
    db.pragma('recursive_triggers = ON')
    if (db.pragma('foreign_keys', { simple: true }) !== 1) {
      throw new Error('Integridade referencial indisponível.')
    }
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

export function runScript(operation) {
  let db
  try {
    db = openDatabase(developmentFile)
    console.info(operation(db))
  } catch (error) {
    console.error('Falha na operação SQLite:', error.code ?? error.message)
    process.exitCode = 1
  } finally {
    db?.close()
  }
}
