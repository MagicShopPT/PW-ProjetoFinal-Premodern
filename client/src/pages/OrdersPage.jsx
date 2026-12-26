import { Link } from 'react-router'
import { useResource } from '../hooks/useResource'
import { Price, RequestError } from '../components/ProductInfo'
import { history, orderLabel } from '../services/orders'

export default function OrdersPage({ seller = false }) {
  const { data, loading, error, retry } = useResource(history.list, seller ? '/seller/orders' : '/orders')
  const path = seller ? '/vendedor/encomendas/' : '/encomendas/'
  return (
    <section className="wrap shop purchase">
      <h1>{seller ? 'As minhas vendas' : 'As minhas encomendas'}</h1>
      {seller && <p>Os subtotais incluem apenas os seus artigos.</p>}
      {loading && <p role="status">A carregar o histórico…</p>}
      {error && <RequestError error={error} retry={retry} />}
      {data && !data.orders.length && <p className="shop-message" role="status">
        {seller ? 'Ainda não tem vendas.' : 'Ainda não fez encomendas.'} <Link to="/produtos">Ver catálogo</Link>
      </p>}
      <ul className="order-list">
        {data?.orders.map(order => (
          <li key={order.id}>
            <Link to={path + order.id}>
              <strong>Encomenda n.º {order.id}</strong>
              <span>{orderLabel(order)}</span>
              <Price product={{ priceCents: order.totalCents }} />
              <span aria-hidden="true">→</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
