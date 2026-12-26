import express from 'express'
import { requireRole } from '../middleware/session.js'
import { protectWrites } from '../middleware/protectWrites.js'
import { ProductError } from '../services/productValidation.js'
import { imageController } from '../controllers/images.js'

export function imageRoutes(options) {
  const router = express.Router()
  const { sessions, origin } = options
  const controller = imageController(options)
  let processing = 0

  function capacity(req, res, next) {
    if (processing >= 2) return res.status(429).json({ error: 'A processar imagens. Aguarde um momento.' })
    processing++
    // Um cliente desligado não liberta a vaga enquanto sharp ainda trabalha.
    let released = false
    res.locals.release = () => {
      if (!released) processing--
      released = true
    }
    res.once('close', () => { if (!res.locals.decoding) res.locals.release() })
    next()
  }

  // Só estes dois pedidos autenticados admitem JSON com uma imagem base64.
  const upload = [
    sessions.requireUser, requireRole('seller'), protectWrites(origin, true), capacity,
    express.json({ limit: '7mb', inflate: false }), protectWrites(origin), controller.save,
  ]
  router.post('/seller/products/with-image', upload)
  router.put('/seller/products/:id/image', upload)
  router.get('/seller/products/:id/image', sessions.requireUser, requireRole('seller'), controller.show)
  router.get('/product-images/:name', controller.show)
  router.use((error, req, res, next) => {
    if (error instanceof ProductError) return res.status(error.status).json({ error: error.message })
    if (error.status === 413) return res.status(413).json({ error: 'A imagem excede o limite.' })
    next(error)
  })
  return router
}
