import { useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { useAuth } from '../context/AuthContext'
import { useResource } from '../hooks/useResource'
import { catalog } from '../services/products'
import ProductVisual from '../components/ProductVisual'
import { Availability, Price, RequestError } from '../components/ProductInfo'
import ProductPagination from '../components/ProductPagination'

const sellerList = query => catalog.list(query, true)

export default function SellerProductsPage() {
  const { setUser } = useAuth()
  const { state } = useLocation()
  const [params] = useSearchParams()
  const { data, loading, error, retry } = useResource(sellerList, params.toString())
  const [message, setMessage] = useState(state?.message || '')
  const [failure, setFailure] = useState(null)
  const [busy, setBusy] = useState(false)

  async function change(product, remove = false) {
    const title = '«' + product.name + '»'
    const action = product.isActive ? 'Desativar' : 'Reativar'
    const question = remove
      ? 'Eliminar definitivamente ' + title + '? Se houver encomendas, o produto será apenas desativado.'
      : action + ' ' + title + '?'
    if (!window.confirm(question)) return
    setBusy(true)
    setMessage('')
    setFailure(null)
    try {
      if (remove) {
        const result = await catalog.remove(product.id)
        setMessage(result.action === 'deleted' ? 'Produto eliminado.' : 'Produto desativado. Histórico preservado.')
      } else {
        await catalog.edit(product.id, { isActive: !product.isActive })
        setMessage(product.isActive ? 'Produto desativado.' : 'Produto reativado.')
      }
      retry()
    } catch (error) {
      if (error.status === 401) setUser(null)
      setFailure(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="wrap shop">
      <div className="shop-title">
        <h1>Os meus produtos</h1>
        <Link className="shop-button" to="/vendedor/produtos/novo">Criar produto</Link>
      </div>
      <p role="status">{message}</p>
      {failure && <RequestError error={failure} />}
      {loading && <p role="status">A carregar os seus produtos…</p>}
      {error && <RequestError error={error} retry={retry} />}
      {data && (
        <>
          {!data.products.length && <p className="shop-message">Não há produtos nesta página.</p>}
          <ul className="seller-list">
            {data.products.map(product => (
              <li key={product.id}>
                <ProductVisual product={product} />
                <div>
                  <h2>{product.name}</h2>
                  <Price product={product} /> · Stock: {product.stock}
                  {product.hasHistory && <p>Com histórico de encomendas</p>}
                </div>
                <Availability product={product} />
                <div className="seller-actions" role="group" aria-label={product.name}>
                  <Link to={'/vendedor/produtos/' + product.id + '/editar'}>Editar</Link>
                  <button disabled={busy} onClick={() => change(product)}>
                    {product.isActive ? 'Desativar' : 'Reativar'}
                  </button>
                  {!product.hasHistory &&
                    <button disabled={busy} onClick={() => change(product, true)}>Eliminar</button>}
                </div>
              </li>
            ))}
          </ul>
          <ProductPagination result={data} params={params} />
        </>
      )}
    </section>
  )
}
