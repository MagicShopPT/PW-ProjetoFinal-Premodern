import { createApp } from './app.js'
import { parseSessionSecret } from './middleware/session.js'
import { openAccountDatabase } from './db/accounts.js'

const secure = process.env.NODE_ENV === 'production'
const origin = process.env.APP_ORIGIN || 'http://127.0.0.1:5173'
const secret = parseSessionSecret(process.env.SESSION_SECRET)
if (!/^https?:\/\//.test(origin) || new URL(origin).origin !== origin || (secure && !origin.startsWith('https://'))) {
  throw new Error('APP_ORIGIN deve indicar a origem exata, com HTTPS em produção.')
}

const port = Number(process.env.PORT ?? 3001)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT deve ser uma porta entre 1 e 65535.')
}

const db = openAccountDatabase()
const app = createApp({ db, origin, secret, secure })
const server = app.listen(port, '127.0.0.1', (error) => {
  if (error) {
    console.error(`Não foi possível iniciar a API na porta ${port}.`)
    closeResources()
    process.exitCode = 1
    return
  }
  console.info(`API disponível em http://127.0.0.1:${port}/api/health`)
})

function closeResources() {
  app.locals.sessions.close()
  if (db.open) db.close()
}

server.once('close', closeResources)
process.once('SIGINT', () => server.close())
process.once('SIGTERM', () => server.close())
