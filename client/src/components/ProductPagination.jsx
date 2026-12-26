import { Link } from 'react-router'

export default function ProductPagination({ result, params }) {
  const { page, totalPages } = result
  function url(number) {
    const next = new URLSearchParams(params)
    next.set('page', number)
    return '?' + next.toString()
  }

  if (page > totalPages && page > 1) return <Link to={url(1)}>Voltar à primeira página</Link>
  if (totalPages <= 1) return null
  return (
    <nav className="catalog-pager" aria-label="Paginação">
      {page > 1 && <Link to={url(page - 1)} rel="prev">← Anterior</Link>}
      <span>Página {page} de {totalPages}</span>
      {page < totalPages && <Link to={url(page + 1)} rel="next">Seguinte →</Link>}
    </nav>
  )
}
