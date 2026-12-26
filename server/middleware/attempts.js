// Janela fixa por processo. Reservar a tentativa antes da operação assíncrona.
export function limitAttempts(limit, identify, now = Date.now) {
  const entries = new Map()
  return (req, res, next) => {
    const time = now()
    const key = identify(req)
    for (const [id, entry] of entries) {
      if (entry.until <= time) entries.delete(id)
    }
    if (!entries.has(key)) entries.set(key, { count: 0, until: time + 15 * 60 * 1000 })
    const entry = entries.get(key)
    if (++entry.count > limit) {
      res.set('Retry-After', String(Math.ceil((entry.until - time) / 1000)))
      return res.status(429).json({ error: 'Demasiadas tentativas. Tente novamente mais tarde.' })
    }
    next()
  }
}
