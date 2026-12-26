import { existsSync, openSync, closeSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { openDatabase } from './connection.js'
import { initialize } from './init.js'

const localFile = fileURLToPath(new URL('./etapa4.sqlite', import.meta.url))
const demoFile = fileURLToPath(new URL('./academica.sqlite', import.meta.url))

export function openAccountDatabase({ createDemo = false } = {}) {
  const demo = createDemo || process.env.ACADEMIC_DEMO === '1'
  if (demo && process.env.NODE_ENV === 'production') {
    throw new Error('Demonstração proibida em produção.')
  }
  const file = demo ? demoFile : localFile
  if (createDemo) closeSync(openSync(file, 'wx', 0o600))
  if (demo && !existsSync(file)) throw new Error('Prepare as contas académicas primeiro.')

  const db = openDatabase(file)
  try {
    // O servidor só cria uma base vazia ou reabre a versão atual.
    // Recusar a versão 1 antes de chamar o inicializador da Etapa 3.
    if (db.pragma('user_version', { simple: true }) === 1) {
      throw new Error('Versão antiga. A atualização exige autorização separada.')
    }
    initialize(db)
    return db
  } catch (error) {
    db.close()
    throw error
  }
}
