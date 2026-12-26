import { useState } from 'react'
import OrderStatus from '../components/OrderStatus'
import { Link, useParams } from 'react-router'
import { useResource } from '../hooks/useResource'
import { RequestError } from '../components/ProductInfo'
import OrderSummary from '../components/OrderSummary'
import { history, orderLabel } from '../services/orders'

export default function OrderDetailsPage({ seller = false, success = false }) {
  const { id } = useParams()
  const [notice, setNotice] = useState(null)
  const path = (seller ? '/seller/orders/' : '/orders/') + encodeURIComponent(id)
  const { data, loading, error, retry } = useResource(history.detail, path)
  const order = data?.order
  return (
    <section className="wrap shop purchase">
      <Link className="return-link" to={seller ? '/vendedor/encomendas' : '/encomendas'}>
        ← {seller ? 'As minhas vendas' : 'As minhas encomendas'}
      </Link>
      {notice?.path === path && <p role="status" className="receipt">{notice.text}</p>}
      {loading && <p role="status">A consultar a encomenda…</p>}
      {error && <RequestError error={error} retry={error.status === 404 ? null : retry} />}
      {order && (
        <>
          {success && <p role="status" className="receipt">Compra simulada registada. Obrigado!</p>}
          <h1>Encomenda n.º {order.id}</h1>
          <p>{orderLabel(order)}</p>
          {seller ? <p>O total apresentado corresponde apenas aos seus produtos.</p>
            : <p className="address">Entrega simulada · {order.shippingAddress}</p>}
          {seller && <OrderStatus path={path} data={data} retry={retry} onSuccess={text => setNotice({ path, text })} />}
          <OrderSummary data={order} />
          <Link className="shop-button" to={seller ? '/vendedor/produtos' : '/produtos'}>
            {seller ? 'Gerir artigos' : 'Voltar ao catálogo'}
          </Link>
        </>
      )}
    </section>
  )
}
