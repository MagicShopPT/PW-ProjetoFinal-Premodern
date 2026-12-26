import { createHmac, randomBytes } from 'node:crypto'
import { findById } from '../repositories/usersRepository.js'

export const MAX_SESSIONS = 1000
const cleanupInterval = 60 * 1000

export function parseSessionSecret(value) {
  const invalid = 'Gere SESSION_SECRET com 32 bytes aleatórios codificados em 64 caracteres hexadecimais.'
  if (typeof value !== 'string' || !/^[0-9a-f]{64}$/i.test(value)) throw new Error(invalid)

  const bytes = Buffer.from(value, 'hex')
  // Recusar baixa diversidade, blocos repetidos e sequências de passo constante.
  const hex = value.toLowerCase()
  const step = (bytes[1] - bytes[0] + 256) % 256
  const sequence = bytes.every((byte, i) => byte === (bytes[0] + i * step) % 256)
  if (new Set(bytes).size < 16 || /^([a-f0-9]{1,32})\1+$/.test(hex) || sequence) throw new Error(invalid)
  return bytes
}

export function sessionStore({ db, secret, secure, now = Date.now }) {
  const sessions = new Map()
  const name = secure ? '__Host-pw_session' : 'pw_session'
  const options = { httpOnly: true, secure, sameSite: 'strict', path: '/' }
  const lifetime = 60 * 60 * 1000

  function key(req) {
    const cookies = (req.get('Cookie') ?? '').split(';').map(part => part.trim())
    const cookie = cookies.find(part => part.startsWith(name + '='))
    const token = cookie?.slice(name.length + 1)
    if (!token || !/^[\w-]{43}$/.test(token)) return null
    return digest(token)
  }

  function digest(token) {
    return createHmac('sha256', secret).update(token).digest('hex')
  }

  function removeExpired(time = now()) {
    for (const [id, session] of sessions) {
      if (session.expires <= time) sessions.delete(id)
    }
  }

  const timer = setInterval(removeExpired, cleanupInterval)
  timer.unref()

  function close() {
    clearInterval(timer)
    sessions.clear()
  }

  function start(req, res, userId) {
    const time = now()
    const previous = key(req)
    if (sessions.size >= MAX_SESSIONS) removeExpired(time)
    // A rotação da sessão do próprio navegador não ocupa uma vaga adicional.
    if (sessions.size >= MAX_SESSIONS && !sessions.has(previous)) return false
    const token = randomBytes(32).toString('base64url')
    sessions.delete(previous)
    sessions.set(digest(token), { userId, expires: time + lifetime })
    res.cookie(name, token, { ...options, maxAge: lifetime })
    return true
  }

  function end(req, res) {
    sessions.delete(key(req))
    res.clearCookie(name, options)
  }

  function requireUser(req, res, next) {
    const session = sessions.get(key(req))
    if (session && session.expires > now()) {
      req.user = findById(db, session.userId)
      if (req.user) {
        req.session = session
        return next()
      }
    }
    end(req, res)
    res.status(401).json({ error: 'Inicie sessão para continuar.' })
  }

  return {
    start, end, requireUser, close,
    get size() { return sessions.size },
  }
}

export function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Inicie sessão para continuar.' })
    if (req.user.role !== role) return res.status(403).json({ error: 'Acesso reservado.' })
    next()
  }
}
