import { readFileSync } from 'node:fs'
import { isDeepStrictEqual } from 'node:util'
import { openDatabase, runScript } from './connection.js'

const schema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')
const applicationId = 0x50574D50 // PWMP

function catalog(db) {
  // O SQL registado inclui CHECK, chaves, colunas geradas, STRICT e corpos dos triggers.
  return db.prepare(`
    SELECT type, name, tbl_name, sql FROM main.sqlite_schema ORDER BY type, name
  `).all().map(row => ({ ...row, sql: row.sql?.replaceAll('\r\n', '\n') }))
}

function referenceCatalog() {
  const reference = openDatabase(':memory:')
  try {
    reference.exec(schema)
    return catalog(reference)
  } finally {
    reference.close()
  }
}

const current = referenceCatalog()
const legacy = current.filter(row => row.name !== 'prevent_item_delete')

function checkIntegrity(db) {
  if (db.pragma('integrity_check', { simple: true }) !== 'ok' ||
      db.pragma('foreign_key_check').length > 0) {
    throw new Error('Falha de integridade SQLite. Inicialização interrompida.')
  }
}

export function initialize(db) {
  return db.transaction(() => {
    const id = db.pragma('application_id', { simple: true })
    const version = db.pragma('user_version', { simple: true })
    const objects = catalog(db)
    const empty = id === 0 && version === 0 && objects.length === 0
    const original = id === 0 && version === 1 && isDeepStrictEqual(objects, legacy)
    const recognized = id === applicationId && version === 2 && isDeepStrictEqual(objects, current)

    if (!empty && !original && !recognized) {
      throw new Error('Esquema desconhecido. Inicialização interrompida.')
    }
    if (!empty) checkIntegrity(db)
    if (!recognized) {
      // Na versão 1, apenas o trigger de eliminação está em falta.
      db.exec(schema)
      if (!isDeepStrictEqual(catalog(db), current)) {
        throw new Error('Estrutura SQLite inesperada.')
      }
      checkIntegrity(db)
      db.pragma(`application_id = ${applicationId}`)
      db.pragma('user_version = 2')
    }
    return 'Esquema SQLite preparado (versão 2).'
  }).immediate()
}

if (import.meta.main) runScript(initialize)
