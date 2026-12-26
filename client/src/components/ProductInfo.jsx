const currency = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' })

export function Price({ product }) {
  return <span className="article-price">{currency.format(product.priceCents / 100)}</span>
}

export function Availability({ product }) {
  if (product.isActive === false) return <span className="stock-tag inactive">Inativo</span>
  return product.available
    ? <span className="stock-tag">Em stock</span>
    : <span className="stock-tag sold">Esgotado</span>
}

export function RequestError({ error, retry }) {
  return (
    <div role="alert" className="catalog-error">
      <p>{error.message}</p>
      {retry && <button className="plain-btn" type="button" onClick={retry}>Tentar novamente</button>}
    </div>
  )
}
