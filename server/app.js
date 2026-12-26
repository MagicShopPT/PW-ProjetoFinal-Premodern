import express from 'express'
import helmet from 'helmet'
import routes from './routes/health.js'
import { notFound, handleError } from './middleware/errors.js'

const app = express()
app.disable('x-powered-by')
app.use(helmet({ strictTransportSecurity: process.env.NODE_ENV === 'production' }))
app.use(express.json({ limit: '16kb' }))
app.use('/api', routes)
app.use(notFound)
app.use(handleError)

export default app
