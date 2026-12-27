import { Router } from 'express'
import { protectWrites } from '../middleware/protectWrites.js'
import { limitAttempts } from '../middleware/attempts.js'
import { cleanEmail } from '../services/accountValidation.js'
import { accountController } from '../controllers/accounts.js'

export function accountRoutes(options) {
  const { db, origin, now, sessions } = options
  const router = Router()
  const controller = accountController(db, sessions)
  const byIp = limitAttempts(30, req => req.ip, now)
  const byEmail = limitAttempts(5, req => cleanEmail(req.body?.email), now)

  router.use(['/auth', '/users'], protectWrites(origin))
  router.post('/auth/register', byIp, controller.register)
  router.post('/auth/login', byIp, byEmail, controller.login)
  router.post('/auth/logout', controller.logout)
  router.get(['/auth/me', '/users/me'], sessions.requireUser, controller.current)
  router.patch('/users/me', sessions.requireUser, controller.updateProfile)

  return router
}
