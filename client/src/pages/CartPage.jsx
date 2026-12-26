import { Link } from 'react-router'
import { useCart } from '../context/CartContext'
import OrderSummary from '../components/OrderSummary'

export default function CartPage({ checkout = false, children }) {
  const actions = useCart()
  const { cart, error, busy, remove, refresh } = actions
  return (
    <section className="wrap shop purchase">
      <p className="eyebrow">Premodern Portugal</p>
      <h1>{checkout ? 'Confirmar encomenda' : 'Carrinho'}</h1>
      {error && <p role="alert" className="catalog-error">{error} <button className="plain-btn" onClick={refresh} disabled={busy}>Atualizar</button></p>}
      {!cart && !error && <p role="status">A carregar o carrinho…</p>}
      {cart && !cart.items.length && <p className="shop-message">O carrinho está vazio. <Link to="/produtos">Explorar o catálogo</Link></p>}
      {cart?.items.length > 0 && (
        <>
          <OrderSummary data={cart} actions={checkout ? null : actions} />
          {!error && !checkout && <button className="plain-btn" disabled={busy} onClick={refresh}>Rever preços e stock</button>}
          <div className="purchase-links">
            {checkout ? <Link to="/carrinho">Rever carrinho</Link> : <>
              <Link to="/produtos">Continuar a explorar</Link>
              <button className="plain-btn" disabled={busy} onClick={() => remove()}>Limpar carrinho</button>
            </>}
            {cart.items.every(item => item.available) && !busy && !checkout &&
              <Link className="shop-button" to="/checkout" onClick={refresh}>Prosseguir para checkout</Link>}
          </div>
          {cart.items.every(item => item.available) && children}
        </>
      )}
    </section>
  )
}
