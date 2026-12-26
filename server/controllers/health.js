export function health(req, res) {
  res.set('Cache-Control', 'no-store')
  res.json({ status: 'ok', service: 'premodern-api' })
}
