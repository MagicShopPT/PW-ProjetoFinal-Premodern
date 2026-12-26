import { Router } from 'express'
import { requireRole } from '../middleware/session.js'
import { protectWrites } from '../middleware/protectWrites.js'
import { orderController } from '../controllers/orders.js'
import { ProductError } from '../services/productValidation.js'
import { OrderError } from '../services/orders.js'

export function orderRoutes({ db, origin, sessions }) {
  const router = Router()
  const controller = orderController(db)
  const buyer = [sessions.requireUser, requireRole('buyer'), protectWrites(origin)]
  const seller = [sessions.requireUser, requireRole('seller'), protectWrites(origin)]

  router.use(['/cart', '/orders', '/seller/orders'], (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (Object.keys(req.query).length) return res.status(400).json({ error: 'Pedido sem parâmetros de consulta.' })
    next()
  })
  router.get('/cart', buyer, controller.cart)
  router.put('/cart/:id', buyer, controller.change)
  router.delete('/cart/:id', buyer, controller.change)
  router.delete('/cart', buyer, controller.change)
  router.post('/orders', buyer, controller.confirm)
  router.get('/orders', buyer, controller.list)
  router.get('/orders/:id', buyer, controller.detail)
  router.get('/seller/orders', seller, controller.list)
  router.get('/seller/orders/:id', seller, controller.detail)
  router.patch('/seller/orders/:id/status', seller, controller.updateStatus)

  router.use((error, req, res, next) => {
    if (error instanceof OrderError || error instanceof ProductError) {
      return res.status(error.status).json({ error: error.message })
    }
    if (error.code?.startsWith('SQLITE_BUSY') || error.code?.startsWith('SQLITE_LOCKED')) {
      return res.status(503).json({ error: 'Base de dados ocupada. Consulte o histórico antes de repetir.' })
    }
    next(error)
  })
  return router
}
