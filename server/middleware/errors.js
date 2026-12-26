export function notFound(req, res) {
  res.status(404).json({ error: 'Recurso não encontrado.' })
}

// O Express identifica o middleware de erros pelos quatro parâmetros.
export function handleError(error, req, res, _next) {
  if (res.headersSent) return _next(error)
  if (error.status === 415) {
    return res.status(415).json({ error: 'Formato do pedido não suportado.' })
  }
  if (error.status === 413) {
    return res.status(413).json({ error: 'Pedido demasiado grande.' })
  }
  if (error.status === 400) {
    return res.status(400).json({ error: 'Pedido inválido.' })
  }
  res.status(500).json({ error: 'Erro interno do servidor.' })
}
