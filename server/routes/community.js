import { Router } from 'express'
import { requireRole } from '../middleware/session.js'
import { protectWrites } from '../middleware/protectWrites.js'
import { ProductError } from '../services/productValidation.js'
import { communityController } from '../controllers/community.js'

export function communityRoutes({ db, origin, sessions }) {
  const router = Router()
  const controller = communityController(db)
  const buyer = [sessions.requireUser, requireRole('buyer'), protectWrites(origin)]
  router.get('/products/:id/reviews', controller.list)
  router.get('/products/:id/reviews/me', buyer, controller.mine)
  router.put('/products/:id/reviews/me', buyer, controller.save)
  router.delete('/products/:id/reviews/me', buyer, controller.remove)
  router.get('/favorites', buyer, controller.favorites)
  router.put('/favorites/:id', buyer, controller.favorite)
  router.delete('/favorites/:id', buyer, controller.favorite)
  router.use((error, req, res, next) => {
    if (error instanceof ProductError) return res.status(error.status).json({ error: error.message })
    next(error)
  })
  return router
}
