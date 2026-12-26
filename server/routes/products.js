import { Router } from 'express'
import { requireRole } from '../middleware/session.js'
import { protectWrites } from '../middleware/protectWrites.js'
import { productController } from '../controllers/products.js'
import { ProductError } from '../services/productValidation.js'

export function productRoutes({ db, origin, sessions, uploadDir }) {
  const router = Router()
  const controller = productController(db, uploadDir)
  const seller = [sessions.requireUser, requireRole('seller'), protectWrites(origin)]

  router.get('/categories', controller.categories)
  router.get('/products', controller.list)
  router.get('/products/:id', controller.detail)
  router.get('/seller/products', seller, controller.list)
  router.get('/seller/products/:id', seller, controller.detail)
  router.post('/products', seller, controller.create)
  router.patch('/products/:id', seller, controller.edit)
  router.delete('/products/:id', seller, controller.remove)

  router.use((error, req, res, next) => {
    if (error instanceof ProductError) return res.status(error.status).json({ error: error.message })
    next(error)
  })
  return router
}
