import { useNavigate } from 'react-router'
import { useCart } from '../context/CartContext'
import CartPage from './CartPage'

export default function CheckoutPage() {
  const { busy, confirm, cart } = useCart()
  const navigate = useNavigate()
  async function submit(event) {
    event.preventDefault()
    const result = await confirm(new FormData(event.currentTarget).get('shippingAddress'))
    if (result) navigate('/encomendas/' + result.order.id + '/confirmada', { replace: true })
  }
  return (
    <CartPage checkout>
      <form key={cart?.version} className="delivery" onSubmit={submit} autoComplete="off">
        <h2>Entrega simulada</h2>
        <label htmlFor="address">Morada de entrega fictícia</label>
        <input id="address" name="shippingAddress" maxLength={200} required pattern=".*\S.*"
          placeholder="Rua do Exemplo, 1, Vila Fictícia" aria-describedby="simulation" />
        <p id="simulation">Utilize apenas dados fictícios. Esta simulação não cobra dinheiro nem envia artigos.</p>
        {cart?.items.some(item => Number.isInteger(item.previousPriceCents)) && (
          <label className="review-price">
            <input type="checkbox" required />
            Li as alterações de preço indicadas acima e aceito o novo total.
          </label>
        )}
        <button className="shop-button" disabled={busy}>{busy ? 'A processar…' : 'Confirmar compra simulada'}</button>
      </form>
    </CartPage>
  )
}
