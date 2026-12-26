import { Router } from 'express'
import { health } from '../controllers/health.js'

const routes = Router()
routes.get('/health', health)

export default routes
