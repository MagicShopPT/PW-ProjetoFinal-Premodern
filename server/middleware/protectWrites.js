import { validBody } from '../services/accountValidation.js'

export function protectWrites(origin, beforeBody = false) {
  return (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (['GET', 'HEAD'].includes(req.method)) return next()
    // Origem exata e cabeçalho que um formulário de outra origem não consegue enviar.
    if (!origin || req.get('Origin') !== origin || req.get('X-PW-Request') !== '1') {
      return res.status(403).json({ error: 'Origem ou cabeçalho do pedido inválido.' })
    }
    if (!req.is('application/json') || (!beforeBody && !validBody(req.body))) {
      return res.status(400).json({ error: 'Envie um objeto JSON.' })
    }
    next()
  }
}
