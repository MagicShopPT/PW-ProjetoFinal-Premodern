import { Price } from './ProductInfo'
import ProductVisual from './ProductVisual'

function Quantity({ item, actions }) {
  const { busy, update, remove } = actions
  const { productId, name, stock, quantity } = item
  function save(event) {
    event.preventDefault()
    const value = Number(new FormData(event.currentTarget).get('quantity'))
    if (value !== quantity) update(productId, value)
  }
  return (
    <div className="line-actions">
      {stock > 0 && (
        <form onSubmit={save}>
          <label>Quantidade
            <input name="quantity" type="number" aria-label={'Quantidade de ' + name} required
              key={quantity} min="1" max={Math.min(stock, 99)} step="1" defaultValue={quantity} />
          </label>
          <button className="plain-btn" disabled={busy}>Atualizar</button>
        </form>
      )}
      <button type="button" className="plain-btn" disabled={busy}
        aria-label={'Remover ' + name} onClick={() => remove(productId)}>Remover</button>
    </div>
  )
}

export default function OrderSummary({ data, actions }) {
  const estimated = Boolean(data.version)
  return (
    <>
      <ul className="purchase-lines">
        {data.items.map(item => (
          <li key={item.productId}>
            {estimated && <ProductVisual product={item} />}
            <div className="line-title">
              <strong>{item.name}</strong>
              {Number.isInteger(item.previousPriceCents) && <p className="catalog-error">
                Preço unitário alterado de <Price product={{ priceCents: item.previousPriceCents }} /> para <Price product={item} />.
              </p>}
              {item.priceCents !== null && <p>{item.quantity} × <Price product={item} /></p>}
              {item.available === false && <p className="catalog-error">
                {item.priceCents === null ? 'Retire este artigo para continuar.' : 'Stock insuficiente: ' + item.stock + ' disponíveis.'}
              </p>}
            </div>
            {actions && <Quantity item={item} actions={actions} />}
            <strong>{item.priceCents !== null && <Price product={{ priceCents: item.subtotalCents }} />}</strong>
          </li>
        ))}
      </ul>
      <p className="order-total">{estimated ? 'Total estimado' : 'Total'} <Price product={{ priceCents: data.totalCents }} /></p>
    </>
  )
}
