import { imageRoutes } from './routes/images.js'
import { communityRoutes } from './routes/community.js'
import express from 'express'
import { productRoutes } from './routes/products.js'
import { orderRoutes } from './routes/orders.js'
import helmet from 'helmet'
import { sessionStore } from './middleware/session.js'
import { accountRoutes } from './routes/accounts.js'
import routes from './routes/health.js'
import { notFound, handleError } from './middleware/errors.js'

export function createApp(options) {
  const app = express()
  app.disable('x-powered-by')
  app.use(helmet({ strictTransportSecurity: process.env.NODE_ENV === 'production' }))
  app.use('/api', routes)
  if (options) {
    const sessions = sessionStore(options)
    app.locals.sessions = sessions
    app.use('/api', imageRoutes({ ...options, sessions }))
    app.use(express.json({ limit: '16kb' }))
    app.use('/api', accountRoutes({ ...options, sessions }))
    app.use('/api', productRoutes({ ...options, sessions }))
    app.use('/api', communityRoutes({ ...options, sessions }))
    app.use('/api', orderRoutes({ ...options, sessions }))
  }
  app.use(notFound)
  app.use(handleError)

  return app
}

// O teste de saúde pode arrancar sem ligação SQLite ou segredos.
export default createApp()
