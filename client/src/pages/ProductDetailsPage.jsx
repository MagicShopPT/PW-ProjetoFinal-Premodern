import { FavoriteButton } from '../context/FavoritesContext'
import Reviews from '../components/Reviews'
import { Link, useLocation, useParams } from 'react-router'
import { useResource } from '../hooks/useResource'
import { catalog } from '../services/products'
import { Availability, Price, RequestError } from '../components/ProductInfo'
import ProductVisual from '../components/ProductVisual'
import { AddProduct } from '../context/CartContext'

export default function ProductDetailsPage() {
  const { id } = useParams()
  const { state } = useLocation()
  const { data, loading, error, retry } = useResource(catalog.detail, id)
  const product = data?.product

  return (
    <section className="wrap shop">
      <Link className="return-link" to={{ pathname: '/produtos', search: state?.filters }}>← Voltar ao catálogo</Link>
      {loading && <p role="status">A carregar o produto…</p>}
      {error && <RequestError error={error} retry={error.status === 404 ? null : retry} />}
      {product && (
        <div className="product-detail">
          <ProductVisual eager product={product} />
          <div>
            <p className="label">{product.category}</p>
            <h1>{product.name}</h1>
            <Price product={product} />
            <p className="description">{product.description}</p>
            <Availability product={product} />
            <dl>
              <dt>Stock disponível</dt><dd>{product.stock}</dd>
              <dt>Vendedor</dt><dd>{product.sellerName}</dd>
            </dl>
            <FavoriteButton product={product} />
            <AddProduct product={product} />
          </div>
        </div>
      )}
      {product && <Reviews key={product.id} id={product.id} />}
    </section>
  )
}
