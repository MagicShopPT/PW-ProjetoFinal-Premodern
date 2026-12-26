import { Router } from 'express'
import { limitAttempts } from '../middleware/attempts.js'
import { cleanEmail, cleanName, validBody, validPassword } from '../services/accountValidation.js'
import { hashPassword, verifyPassword } from '../services/passwords.js'
import { credentialsByEmail, findById, insertBuyer, updateNames } from '../repositories/usersRepository.js'

export function accountRoutes(options) {
  const { db, origin, now, sessions } = options
  const router = Router()
  const byIp = limitAttempts(30, req => req.ip, now)
  const byEmail = limitAttempts(5, req => cleanEmail(req.body?.email), now)

  router.use(['/auth', '/users'], (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (['GET', 'HEAD'].includes(req.method)) return next()
    // Origem exata e cabeçalho que um formulário de outra origem não consegue enviar.
    if (!origin || req.get('Origin') !== origin || req.get('X-PW-Request') !== '1') {
      return res.status(403).json({ error: 'Origem ou cabeçalho do pedido inválido.' })
    }
    if (!req.is('application/json') || !validBody(req.body)) {
      return res.status(400).json({ error: 'Envie um objeto JSON.' })
    }
    next()
  })

  router.post('/auth/register', byIp, async (req, res) => {
    const firstName = cleanName(req.body.firstName)
    const lastName = cleanName(req.body.lastName)
    const email = cleanEmail(req.body.email)
    const { password } = req.body
    if (!firstName || !lastName || !email || !validPassword(password)) {
      return res.status(400).json({ error: 'Verifique os nomes, o email e a palavra-passe (12 a 128 caracteres).' })
    }

    const passwordHash = await hashPassword(password)
    try {
      const id = insertBuyer(db, { firstName, lastName, email, passwordHash })
      res.status(201).json({ user: findById(db, id) })
    } catch (error) {
      // A restrição UNIQUE protege também contra dois registos simultâneos.
      if (error.code !== 'SQLITE_CONSTRAINT_UNIQUE') throw error
      res.status(409).json({ error: 'Não foi possível registar este email.' })
    }
  })

  router.post('/auth/login', byIp, byEmail, async (req, res) => {
    const email = cleanEmail(req.body.email)
    const { password } = req.body
    if (!email || typeof password !== 'string' || !password || password.length > 128) {
      return res.status(400).json({ error: 'Introduza um email e uma palavra-passe válidos.' })
    }
    const account = credentialsByEmail(db, email)
    if (!await verifyPassword(password, account?.password_hash)) {
      return res.status(401).json({ error: 'Email ou palavra-passe incorretos.' })
    }
    if (!sessions.start(req, res, account.id)) {
      res.set('Retry-After', '60')
      return res.status(503).json({ error: 'Limite de sessões atingido. Tente novamente mais tarde.' })
    }
    res.json({ user: findById(db, account.id) })
  })

  router.post('/auth/logout', (req, res) => {
    sessions.end(req, res)
    res.json({ message: 'Sessão terminada.' })
  })

  router.get(['/auth/me', '/users/me'], sessions.requireUser, (req, res) => {
    res.json({ user: req.user })
  })

  router.patch('/users/me', sessions.requireUser, (req, res) => {
    const fields = Object.keys(req.body)
    if (fields.some(field => !['firstName', 'lastName'].includes(field))) {
      return res.status(403).json({ error: 'Só pode alterar o nome próprio e o apelido.' })
    }
    const firstName = fields.includes('firstName') ? cleanName(req.body.firstName) : req.user.first_name
    const lastName = fields.includes('lastName') ? cleanName(req.body.lastName) : req.user.last_name
    if (!fields.length || !firstName || !lastName) {
      return res.status(400).json({ error: 'Indique nomes válidos com até 60 caracteres por campo.' })
    }
    res.json({ user: updateNames(db, req.user.id, firstName, lastName) })
  })

  return router
}
