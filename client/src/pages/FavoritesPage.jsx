import { Link } from 'react-router'
import { FavoriteButton, useFavorites } from '../context/FavoritesContext'
import { Price, Availability, RequestError } from '../components/ProductInfo'
import ProductVisual from '../components/ProductVisual'
import { AddProduct } from '../context/CartContext'

export default function FavoritesPage() {
  const { data, loading, error, retry } = useFavorites()
  return (
    <section className="wrap shop">
      <h1>Os meus favoritos</h1>
      <p>Guardar um artigo não reserva stock.</p>
      {loading && <p role="status">A carregar favoritos…</p>}
      {error && <RequestError error={error} retry={retry} />}
      {data && !data.products.length && <p className="shop-message" role="status">
        Ainda não tem favoritos. <Link to="/produtos">Explorar o catálogo</Link>
      </p>}
      <div className="product-grid favorites-grid">
        {data?.products.map(product => (
          <article key={product.id}>
            {product.unavailable ? <p>Artigo indisponível</p> : (
              <Link to={'/produtos/' + product.id}>
                <ProductVisual product={product} />
                <h2>{product.name}</h2>
                <Price product={product} />
                <Availability product={product} />
              </Link>
            )}
            <FavoriteButton product={product} />
            {!product.unavailable && <AddProduct product={product} />}
          </article>
        ))}
      </div>
    </section>
  )
}
