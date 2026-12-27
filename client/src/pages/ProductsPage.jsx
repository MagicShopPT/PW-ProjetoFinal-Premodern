import { useFields } from '../hooks/useFields'
import { FavoriteButton } from '../context/FavoritesContext'
import { Link, useSearchParams } from 'react-router'
import { useResource } from '../hooks/useResource'
import { catalog } from '../services/products'
import ProductVisual from '../components/ProductVisual'
import { AddProduct } from '../context/CartContext'
import { Price, Availability, RequestError } from '../components/ProductInfo'
import ProductPagination from '../components/ProductPagination'

export default function ProductsPage() {
  const [params, setParams] = useSearchParams()
  const options = useResource(catalog.options)
  const { data, loading, error, retry } = useResource(catalog.list, params.toString())

  return (
    <section className="wrap shop">
      <div className="shop-title">
        <h1>Catálogo</h1>
        {data && <p role="status">{data.total} {data.total === 1 ? 'produto' : 'produtos'}</p>}
      </div>
      <Filters key={params.toString()} params={params} options={options} setParams={setParams} />
      {options.error && <RequestError error={options.error} retry={options.retry} />}
      {loading && <p role="status">A carregar produtos…</p>}
      {error && <RequestError error={error} retry={retry} />}
      {data && (
        <>
          {!data.products.length && <p className="shop-message" role="status">
            {params.size ? 'Não encontrámos artigos para esta seleção.' : 'Ainda não existem produtos publicados.'}
          </p>}
          <div className="product-grid">
            {data.products.map(product => (
              <article key={product.id}>
                <Link to={'/produtos/' + product.id} state={{ filters: params.toString() }}>
                  <ProductVisual product={product} />
                  <div className="tile-info">
                    <p className="eyebrow">{product.category}</p>
                    <h2>{product.name}</h2>
                    <Price product={product} />
                    <Availability product={product} />
                  </div>
                </Link>
                <FavoriteButton product={product} />
                <AddProduct product={product} />
              </article>
            ))}
          </div>
          <ProductPagination result={data} params={params} />
        </>
      )}
    </section>
  )
}

function Filters({ params, options, setParams }) {
  const { values, field } = useFields({
    search: params.get('search') || '',
    category: params.get('category') || '',
    sort: params.get('sort') || 'recent',
  })
  function filter(event) {
    event.preventDefault()
    const next = new URLSearchParams()
    for (const [field, value] of Object.entries(values)) {
      if (value.trim()) next.set(field, value.trim())
    }
    setParams(next)
  }

  return (
    <form className="filters" onSubmit={filter}>
      <label>Pesquisar
        <input type="search" {...field('search')} maxLength={100} placeholder="Nome ou descrição" />
      </label>
      <label>Categoria
        <select {...field('category')} disabled={!options.data} key={Boolean(options.data)}>
          <option value="">{options.loading ? 'A carregar…' : 'Todas as categorias'}</option>
          {options.data?.categories.map(c => <option value={c.id} key={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label>Ordenar por
        <select {...field('sort')}>
          <option value="recent">Mais recentes</option>
          <option value="name">Nome (A–Z)</option>
          <option value="price_asc">Preço crescente</option>
          <option value="price_desc">Preço decrescente</option>
        </select>
      </label>
      <button className="shop-button" type="submit">Pesquisar</button>
      {params.size > 0 && <Link to="/produtos">Limpar filtros</Link>}
    </form>
  )
}
